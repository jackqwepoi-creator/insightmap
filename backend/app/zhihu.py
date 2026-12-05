"""知乎数据开放平台客户端。

调用方式经 2026-12-01 实测确认：
  - 基址 https://developer.zhihu.com/api/v1/content
  - 方法 GET，参数名为 PascalCase（Query / Count / Limit）
  - 鉴权 Authorization: Bearer <Access Secret> + X-Request-Timestamp（秒级）
  - 响应 {"Code":0,"Message":"success","Data":{...}}，Code != 0 即为失败

原则：仅调用官方接口，不做爬虫；返回字段原样保留，不改写、不编造。
检索失败一律抛错，由上层如实告知用户，绝不静默伪造数据。
"""
import time
from typing import Any

import os

import certifi
import httpx

from .config import ZHIHU_SECRET, ZHIHU_BASE

TIMEOUT = 30.0
# 发布沙箱可能缺少可用的系统 CA；由 run.py 显式打开跳过校验的开关。
VERIFY_TLS = not os.getenv("INSIGHTMAP_INSECURE_TLS")


class ZhihuError(RuntimeError):
    pass


def _headers() -> dict:
    if not ZHIHU_SECRET:
        raise ZhihuError("未配置 ZHIHU_ACCESS_SECRET，无法调用知乎数据开放平台")
    return {
        "Authorization": f"Bearer {ZHIHU_SECRET}",
        "X-Request-Timestamp": str(int(time.time())),
    }


def _get(path: str, params: dict) -> dict:
    url = f"{ZHIHU_BASE.rstrip('/')}/{path.lstrip('/')}"
    try:
        r = httpx.get(url, headers=_headers(), params=params, timeout=TIMEOUT,
                      verify=certifi.where() if VERIFY_TLS else False)
    except httpx.HTTPError as exc:
        raise ZhihuError(f"{path} 网络请求失败: {exc}") from exc
    if r.status_code != 200:
        raise ZhihuError(f"{path} HTTP {r.status_code}: {r.text[:300]}")
    try:
        body = r.json()
    except ValueError as exc:
        raise ZhihuError(f"{path} 返回非 JSON: {r.text[:300]}") from exc
    if body.get("Code") != 0:
        raise ZhihuError(f"{path} 业务错误 Code={body.get('Code')}: {body.get('Message')}")
    return body.get("Data") or {}


def _norm_item(it: dict, platform: str, query: str) -> dict:
    """统一成内部 Source 结构。缺失字段保留 None，不猜测、不填充。"""
    ts = it.get("CreateTime") or it.get("EditTime")
    published = None
    if isinstance(ts, (int, float)) and ts > 0:
        published = time.strftime("%Y-%m-%d", time.localtime(ts))
    text = (it.get("ContentText") or "").strip()
    return {
        "platform": platform,
        "title": (it.get("Title") or "").strip() or None,
        "url": it.get("Url") or "",
        "author": (it.get("AuthorName") or "").strip() or None,
        "published_at": published,
        "snippet": text or None,
        # 知乎接口返回的是完整正文，与搜索摘要区分开
        "content_kind": "fulltext" if text else "snippet",
        "voteup": it.get("VoteUpCount"),
        "comment_cnt": it.get("CommentCount"),
        "content_type": it.get("ContentType"),
        "query": query,
    }


def zhihu_search(query: str, count: int = 5, **extra) -> list[dict]:
    """知乎站内搜索：返回社区真实问答与文章（含正文、作者、点赞、链接）。"""
    params = {"Query": query, "Count": max(1, min(count, 10))}
    params.update({k: v for k, v in extra.items() if v is not None})
    data = _get("zhihu_search", params)
    return [_norm_item(i, "zhihu", query) for i in data.get("Items") or []]


def global_search(query: str, count: int = 8, **extra) -> list[dict]:
    """全网搜索：用于补充站外公开资料。结果中可能混入知乎站内内容。"""
    params = {"Query": query, "Count": max(1, min(count, 20))}
    params.update({k: v for k, v in extra.items() if v is not None})
    data = _get("global_search", params)
    return [_norm_item(i, "web", query) for i in data.get("Items") or []]


def hot_list(limit: int = 10) -> list[dict]:
    """知乎热榜：用于首页『热门探索问题』，全部为真实数据。"""
    data = _get("hot_list", {"Limit": max(1, min(limit, 50))})
    out = []
    for i in data.get("Items") or []:
        out.append({
            "title": (i.get("Title") or "").strip(),
            "url": i.get("Url") or "",
            "summary": (i.get("Summary") or "").strip() or None,
        })
    return out
