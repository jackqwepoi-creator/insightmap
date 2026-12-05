"""模型调用层：复用知乎直答的 OpenAI 兼容接口。

实测确认（2026-12-01）：
  POST https://developer.zhihu.com/v1/chat/completions
  Header: Authorization: Bearer <Access Secret> + X-Request-Timestamp
  Body:   {model, messages, stream}  —— 仅这三个字段被官方保证
  档位:   zhida-fast-1p5 / zhida-thinking-1p5 / zhida-agent

额度有限（直答 100 次/天），调用处需谨慎，不做无意义重试。
"""
import json
import re
import threading
import time
from typing import Any

import os

import certifi
import httpx

from .config import LLM_BASE, LLM_KEY, LLM_MODEL, LLM_MODEL_DEEP

TIMEOUT = 180.0
VERIFY_TLS = not os.getenv("INSIGHTMAP_INSECURE_TLS")
MIN_CALL_GAP = 6.0          # 直答有短时频率限制，实测突发调用会触发 HTTP 429
_call_lock = threading.Lock()
_last_call_at = 0.0


def _wait_for_slot() -> None:
    """所有直答调用统一限速，避免并发/连续研究触发短时 429。"""
    global _last_call_at
    with _call_lock:
        now = time.monotonic()
        gap = MIN_CALL_GAP - (now - _last_call_at)
        if gap > 0:
            time.sleep(gap)
        _last_call_at = time.monotonic()


class LLMError(RuntimeError):
    pass


def _headers() -> dict:
    if not LLM_KEY:
        raise LLMError("未配置 ZHIHU_ACCESS_SECRET，无法调用直答模型")
    return {
        "Authorization": f"Bearer {LLM_KEY}",
        "X-Request-Timestamp": str(int(time.time())),
        "Content-Type": "application/json",
    }


def chat(messages: list[dict], deep: bool = False, retries: int = 2, model: str | None = None) -> str:
    """调用直答，返回助手消息正文。

    仅对网络抖动和 5xx 重试；业务错误（鉴权、参数、额度）立即失败，不浪费额度。
    失败抛错，绝不返回编造内容。
    """
    payload = {
        "model": model or (LLM_MODEL_DEEP if deep else LLM_MODEL),
        "messages": messages,
        "stream": False,
    }

    last = ""
    for attempt in range(retries + 1):
        _wait_for_slot()
        try:
            r = httpx.post(LLM_BASE, headers=_headers(), json=payload, timeout=TIMEOUT,
                           verify=certifi.where() if VERIFY_TLS else False)
        except httpx.HTTPError as exc:
            last = f"直答请求失败: {exc}"
            if attempt < retries:
                time.sleep(2.0 * (attempt + 1))   # DNS/连接抖动，退避后重试
                continue
            raise LLMError(last) from exc

        if r.status_code == 429:
            # 直答短时频率限制可能持续数十秒；优先遵循 Retry-After，
            # 否则按 20/40 秒退避，避免因一次 429 丢失报告或关系分析。
            last = "直答 HTTP 429: rate limit exceeded"
            if attempt < retries:
                delay = 0.0
                raw_retry = r.headers.get("Retry-After")
                if raw_retry:
                    try:
                        delay = float(raw_retry)
                    except ValueError:
                        delay = 0.0
                if delay <= 0:
                    delay = 20.0 * (attempt + 1)
                time.sleep(min(delay, 90.0))
                continue
            raise LLMError(last)
        if r.status_code >= 500:
            last = f"直答 HTTP {r.status_code}: {r.text[:200]}"
            if attempt < retries:
                time.sleep(2.0 * (attempt + 1))
                continue
            raise LLMError(last)
        if r.status_code != 200:
            raise LLMError(f"直答 HTTP {r.status_code}: {r.text[:300]}")

        try:
            data = r.json()
        except ValueError as exc:
            raise LLMError(f"直答返回非 JSON: {r.text[:300]}") from exc
        if data.get("error"):
            raise LLMError(f"直答错误: {data['error']}")

        choices = data.get("choices") or []
        if not choices:
            raise LLMError("直答未返回任何结果")
        content = (choices[0].get("message") or {}).get("content") or ""
        if not content.strip():
            raise LLMError("直答返回空内容")
        return content.strip()

    raise LLMError(last or "直答调用失败")


_FENCE = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.S)


def chat_json(messages: list[dict], deep: bool = False, retries: int = 1, model: str | None = None) -> Any:
    """要求模型返回严格 JSON 并解析。

    直答偶尔会拒答或返回自然语言（例如「抱歉，我无法提供更多信息」），
    此时追加一条更强硬的格式指令重试。仍失败则抛错，不猜测、不填充默认值。
    """
    last_raw = ""
    for attempt in range(retries + 1):
        msgs = messages
        if attempt > 0:
            # 重试时把格式要求提到最后一条，并明确禁止拒答式回复
            msgs = messages + [{
                "role": "user",
                "content": "你刚才没有按要求输出 JSON。请不要说明、不要道歉、"
                           "不要拒答，直接输出符合上述格式的 JSON 本身，"
                           "以 { 或 [ 开头。",
            }]
        raw = chat(msgs, deep=deep, model=model)
        last_raw = raw
        text = raw.strip()

        m = _FENCE.search(text)
        if m:
            text = m.group(1).strip()

        try:
            return json.loads(text)
        except json.JSONDecodeError:
            pass

        # 容错：截取最外层 JSON 结构
        parsed = None
        for lo, hi in (("{", "}"), ("[", "]")):
            s, e = text.find(lo), text.rfind(hi)
            if s != -1 and e > s:
                try:
                    parsed = json.loads(text[s:e + 1])
                    break
                except json.JSONDecodeError:
                    continue
        if parsed is not None:
            return parsed

    raise LLMError(f"模型未返回可解析的 JSON，原文前 300 字：{last_raw[:300]}")
