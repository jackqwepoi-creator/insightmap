"""研究结果缓存。

目的：直答每日仅 100 次额度，每次完整研究消耗 5 次。
相同问题直接复用已有研究，把额度留给真正的新问题。

设计取舍：
  - 只有 status='done' 且确实产出了观点的研究才进缓存，失败的不缓存。
  - 问题文本做归一化（去空白、统一标点、转小写）后匹配，
    「考研还是就业?」与「考研还是就业？」视为同一问题。
  - 缓存永不自动过期：知乎内容会变，但研究结果本身是对当时材料的忠实记录，
    用户可以主动要求重新研究。界面必须标明这是复用结果及其原始时间。
"""
import re
import unicodedata
from datetime import datetime, timezone

from .db import db

# 中英文标点统一映射
_PUNCT = str.maketrans({
    "？": "?", "！": "!", "，": ",", "。": ".", "；": ";", "：": ":",
    "（": "(", "）": ")", "、": ",", "“": '"', "”": '"', "‘": "'", "’": "'",
})


def normalize(question: str) -> str:
    """归一化问题文本，用于缓存键。"""
    s = unicodedata.normalize("NFKC", question or "").strip().lower()
    s = s.translate(_PUNCT)
    s = re.sub(r"\s+", "", s)          # 中文场景下空格无语义，一并去掉
    s = re.sub(r"[?!.,;:]+$", "", s)   # 去掉结尾标点
    return s


def _now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def lookup(question: str) -> dict | None:
    """查找可复用的研究。返回 None 表示需要真正执行研究。"""
    key = normalize(question)
    if not key:
        return None
    with db() as conn:
        row = conn.execute(
            "SELECT c.research_id, c.hit_count, r.question, r.created_at, r.status,"
            "       (SELECT COUNT(*) FROM viewpoint v WHERE v.research_id=r.id) vp"
            "  FROM question_cache c JOIN research r ON r.id = c.research_id"
            " WHERE c.norm_question = ?", (key,)).fetchone()
        if not row:
            return None
        # 缓存指向的研究若已不可用（被删或无观点），清掉这条缓存
        if row["status"] != "done" or row["vp"] == 0:
            conn.execute("DELETE FROM question_cache WHERE norm_question=?", (key,))
            return None
        conn.execute(
            "UPDATE question_cache SET hit_count = hit_count + 1, last_hit_at = ?"
            " WHERE norm_question = ?", (_now(), key))
        return {
            "research_id": row["research_id"],
            "origin_question": row["question"],
            "origin_created_at": row["created_at"],
            "hit_count": row["hit_count"] + 1,
            "viewpoint_count": row["vp"],
        }


def save(question: str, research_id: str) -> bool:
    """研究成功后登记缓存。只缓存真正产出观点的研究。"""
    key = normalize(question)
    if not key:
        return False
    with db() as conn:
        row = conn.execute(
            "SELECT status, (SELECT COUNT(*) FROM viewpoint v WHERE v.research_id=?) vp"
            "  FROM research WHERE id=?", (research_id, research_id)).fetchone()
        if not row or row["status"] != "done" or row["vp"] == 0:
            return False
        conn.execute(
            "INSERT INTO question_cache (norm_question, research_id, hit_count, created_at)"
            " VALUES (?,?,0,?)"
            " ON CONFLICT(norm_question) DO UPDATE SET research_id=excluded.research_id,"
            " created_at=excluded.created_at", (key, research_id, _now()))
    return True


def stats() -> dict:
    with db() as conn:
        row = conn.execute(
            "SELECT COUNT(*) n, COALESCE(SUM(hit_count),0) hits FROM question_cache").fetchone()
    hits = row["hits"]
    return {
        "cached_questions": row["n"],
        "total_hits": hits,
        # 每次复用省下 5 次直答调用
        "saved_llm_calls": hits * 5,
    }


def backfill() -> int:
    """为已完成但未登记的历史研究补建缓存。"""
    n = 0
    with db() as conn:
        rows = conn.execute(
            "SELECT r.id, r.question FROM research r"
            " WHERE r.status='done'"
            "   AND (SELECT COUNT(*) FROM viewpoint v WHERE v.research_id=r.id) > 0"
            " ORDER BY r.created_at ASC").fetchall()
    for r in rows:
        if save(r["question"], r["id"]):
            n += 1
    return n
