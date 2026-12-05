"""研究任务接口。研究在后台线程执行，前端轮询进度。"""
import json
import threading
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..config import capability_status
from ..db import db, rows_to_dicts
from ..pipeline import run_research, explore_viewpoint, reverse_explore, whatif_analyze, assist_explain
from ..llm import LLMError
from ..zhihu import ZhihuError
from .. import cache
from .. import prompts

router = APIRouter(tags=["research"])

_running: set[str] = set()
_lock = threading.Lock()


def now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


class CreateResearch(BaseModel):
    question: str = Field(min_length=4, max_length=200)
    force: bool = False          # true = 忽略缓存，强制重新研究


def _kickoff(rid: str, question: str) -> None:
    def worker():
        try:
            run_research(rid, question)
            cache.save(question, rid)      # 成功后登记缓存
        finally:
            with _lock:
                _running.discard(rid)
    with _lock:
        if rid in _running:
            return
        _running.add(rid)
    threading.Thread(target=worker, daemon=True).start()


@router.post("/research")
def create_research(body: CreateResearch):
    q = body.question.strip()
    if not q:
        raise HTTPException(400, "问题不能为空")

    caps = capability_status()

    # 命中缓存则直接复用，不消耗任何额度
    if not body.force:
        hit = cache.lookup(q)
        if hit:
            return {
                "id": hit["research_id"], "question": q, "status": "done",
                "stage": "done", "stage_note": "复用已有研究结果",
                "error": None, "cached": True,
                "origin_question": hit["origin_question"],
                "origin_created_at": hit["origin_created_at"],
                "created_at": hit["origin_created_at"],
            }

    rid = uuid.uuid4().hex[:12]
    ts = now()

    # 能力未就绪时如实标记失败，不生成任何假数据
    if not caps["zhihu_search"]:
        status, stage, note, err = (
            "failed", "blocked", "检索能力未就绪",
            "未配置 ZHIHU_ACCESS_SECRET，无法调用知乎数据开放平台。")
    elif not caps["llm"]:
        status, stage, note, err = (
            "failed", "blocked", "模型能力未就绪",
            "未配置直答模型，无法进行问题拆解与观点分析。")
    else:
        status, stage, note, err = "pending", "queued", "已创建，正在启动研究", None

    with db() as conn:
        conn.execute(
            "INSERT INTO research (id, question, status, stage, stage_note, error,"
            " source_count, is_demo, created_at, updated_at) VALUES (?,?,?,?,?,?,0,0,?,?)",
            (rid, q, status, stage, note, err, ts, ts),
        )

    if status == "pending":
        _kickoff(rid, q)

    return {"id": rid, "question": q, "status": status, "stage": stage,
            "stage_note": note, "error": err, "cached": False, "created_at": ts}


@router.get("/cache/stats")
def cache_stats():
    """缓存统计，用于展示额度节省情况。"""
    return cache.stats()


@router.get("/research")
def list_research(limit: int = 20):
    limit = max(1, min(limit, 100))
    with db() as conn:
        rows = conn.execute(
            "SELECT id, question, status, stage, source_count, created_at"
            " FROM research ORDER BY created_at DESC LIMIT ?", (limit,)
        ).fetchall()
    return {"items": rows_to_dicts(rows)}


@router.get("/research/{rid}/status")
def research_status(rid: str):
    """轻量轮询接口：只返回进度，不返回全量数据。

    附带孤儿任务自愈：若进程重启导致后台线程丢失，但数据已齐备，
    则按实际产出判定为完成，避免前端永远停在进度页。
    """
    with db() as conn:
        row = conn.execute(
            "SELECT id,status,stage,stage_note,error,source_count FROM research WHERE id=?",
            (rid,)).fetchone()
        if not row:
            raise HTTPException(404, "研究任务不存在")
        vp = conn.execute(
            "SELECT COUNT(*) FROM viewpoint WHERE research_id=?", (rid,)).fetchone()[0]
        sq = conn.execute(
            "SELECT COUNT(*) FROM subquestion WHERE research_id=?", (rid,)).fetchone()[0]
        has_report = conn.execute(
            "SELECT COUNT(*) FROM report WHERE research_id=?", (rid,)).fetchone()[0] > 0

        d = dict(row)
        with _lock:
            alive = rid in _running
        if d["status"] in ("pending", "running") and not alive:
            if vp > 0:
                # 观点已产出 → 按实际成果判完成
                note = "研究完成" if has_report else "研究完成（部分环节未完成）"
                conn.execute(
                    "UPDATE research SET status='done', stage='done', stage_note=?,"
                    " updated_at=? WHERE id=?", (note, now(), rid))
                d.update({"status": "done", "stage": "done", "stage_note": note})
            else:
                # 无任何观点且无线程在跑 → 任务已中断，如实判失败
                err = d.get("error") or "研究进程已中断（可能因服务重启），未产出结果。"
                conn.execute(
                    "UPDATE research SET status='failed', stage='interrupted',"
                    " stage_note='研究未能完成', error=?, updated_at=? WHERE id=?",
                    (err, now(), rid))
                d.update({"status": "failed", "stage": "interrupted",
                          "stage_note": "研究未能完成", "error": err})

    d.update({"viewpoint_count": vp, "subquestion_count": sq})
    return d


@router.get("/research/{rid}")
def get_research(rid: str):
    with db() as conn:
        row = conn.execute("SELECT * FROM research WHERE id=?", (rid,)).fetchone()
        if not row:
            raise HTTPException(404, "研究任务不存在")

        subs = rows_to_dicts(conn.execute(
            "SELECT * FROM subquestion WHERE research_id=? ORDER BY idx", (rid,)).fetchall())
        for s in subs:
            try:
                s["keywords"] = json.loads(s.get("keywords") or "[]")
            except json.JSONDecodeError:
                s["keywords"] = []

        srcs = rows_to_dicts(conn.execute(
            "SELECT * FROM source WHERE research_id=? ORDER BY id", (rid,)).fetchall())
        vps = rows_to_dicts(conn.execute(
            "SELECT * FROM viewpoint WHERE research_id=? ORDER BY idx", (rid,)).fetchall())
        evs = rows_to_dicts(conn.execute(
            "SELECT * FROM evidence WHERE research_id=?", (rid,)).fetchall())
        rels = rows_to_dicts(conn.execute(
            "SELECT * FROM relation WHERE research_id=?", (rid,)).fetchall())

        rep_row = conn.execute(
            "SELECT content, created_at FROM report WHERE research_id=?", (rid,)).fetchone()
        report = None
        if rep_row:
            try:
                report = json.loads(rep_row["content"])
            except json.JSONDecodeError:
                report = None

        # 每个观点挂上它的证据，前端可直接渲染证据卡片
        by_vp: dict[int, list] = {}
        src_map = {s["id"]: s for s in srcs}
        for e in evs:
            item = dict(e)
            item["source"] = src_map.get(e["source_id"])
            by_vp.setdefault(e["viewpoint_id"], []).append(item)
        for v in vps:
            v["evidence"] = by_vp.get(v["id"], [])

    return {"research": dict(row), "subquestions": subs, "sources": srcs,
            "viewpoints": vps, "relations": rels, "report": report}


class ExploreBody(BaseModel):
    viewpoint_id: int
    action: str


@router.get("/explore/actions")
def explore_actions():
    """可用的继续探索方向，供前端渲染按钮。"""
    return {"actions": [{"key": k, "label": v} for k, v in prompts.EXPLORE_ACTIONS.items()]}


@router.post("/research/{rid}/explore")
def explore(rid: str, body: ExploreBody):
    """围绕某个观点继续探索。增量更新，不会重新生成整份研究。"""
    caps = capability_status()
    if not caps["llm"] or not caps["zhihu_search"]:
        raise HTTPException(503, "官方能力未就绪，无法继续探索")

    with db() as conn:
        r = conn.execute("SELECT status FROM research WHERE id=?", (rid,)).fetchone()
    if not r:
        raise HTTPException(404, "研究任务不存在")
    if r["status"] != "done":
        raise HTTPException(409, "研究尚未完成，暂时无法继续探索")

    try:
        return explore_viewpoint(rid, body.viewpoint_id, body.action)
    except (LLMError, ZhihuError) as exc:
        raise HTTPException(502, f"继续探索失败：{exc}")


class ReverseBody(BaseModel):
    claim: str = Field(min_length=4, max_length=300)


class WhatIfBody(BaseModel):
    condition: str = Field(min_length=2, max_length=160)


@router.post("/research/{rid}/whatif")
def whatif(rid: str, body: WhatIfBody):
    """假设挑战：只基于已有研究材料做条件推演，明确不新增检索。"""
    with db() as conn:
        r = conn.execute("SELECT status FROM research WHERE id=?", (rid,)).fetchone()
    if not r:
        raise HTTPException(404, "研究任务不存在")
    if r["status"] != "done":
        raise HTTPException(409, "研究尚未完成，暂时无法做条件推演")
    try:
        return whatif_analyze(rid, body.condition)
    except LLMError as exc:
        raise HTTPException(502, f"条件推演失败：{exc}")


class AssistBody(BaseModel):
    viewpoint_id: int


@router.post("/research/{rid}/assist")
def assist(rid: str, body: AssistBody):
    """直答 Agent 档位辅助解释：只解释当前观点与证据，不参与核心流程。"""
    try:
        return assist_explain(rid, body.viewpoint_id)
    except LLMError as exc:
        raise HTTPException(502, f"辅助解释失败：{exc}")


class FeedbackBody(BaseModel):
    research_id: str | None = None
    target_type: str          # viewpoint | evidence | source | report
    target_id: str = ""
    kind: str                 # 归类错误 | 来源打不开 | 证据不支持 | 缺少反方材料 | 分析错误
    note: str = ""


@router.post("/research/{rid}/reverse")
def reverse(rid: str, body: ReverseBody):
    """反向探索：在用户自己相信的观点里找盲区。"""
    caps = capability_status()
    if not caps["llm"] or not caps["zhihu_search"]:
        raise HTTPException(503, "官方能力未就绪，无法反向探索")
    with db() as conn:
        r = conn.execute("SELECT status FROM research WHERE id=?", (rid,)).fetchone()
    if not r:
        raise HTTPException(404, "研究任务不存在")
    if r["status"] != "done":
        raise HTTPException(409, "研究尚未完成，暂时无法反向探索")
    try:
        return reverse_explore(rid, body.claim)
    except (LLMError, ZhihuError) as exc:
        raise HTTPException(502, f"反向探索失败：{exc}")


@router.post("/feedback")
def submit_feedback(body: FeedbackBody):
    """用户反馈：记为后续优化依据。"""
    valid_kinds = {"归类错误", "来源打不开", "证据不支持", "缺少反方材料", "分析错误"}
    if body.kind not in valid_kinds:
        raise HTTPException(400, f"反馈类型无效，可选：{', '.join(valid_kinds)}")
    with db() as conn:
        conn.execute(
            "INSERT INTO feedback (research_id, target_type, target_id, kind, note, created_at)"
            " VALUES (?,?,?,?,?,?)",
            (body.research_id, body.target_type, body.target_id, body.kind,
             body.note.strip(), now()))
    return {"ok": True}


@router.get("/feedback")
def list_feedback(limit: int = 50):
    with db() as conn:
        rows = conn.execute(
            "SELECT id, research_id, target_type, target_id, kind, note, created_at"
            " FROM feedback ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    return {"items": rows_to_dicts(rows)}


@router.post("/favorites")
def save_favorite(body: dict):
    """收藏存到服务端，使个人研究空间在换设备后依然可用。"""
    kind = body.get("kind")     # viewpoint | evidence | source
    item = body.get("item") or {}
    if kind not in ("viewpoint", "evidence", "source"):
        raise HTTPException(400, "收藏类型无效")
    rid = body.get("research_id") or ""
    with db() as conn:
        key = f"{rid}:{kind}:{item.get('id')}"
        row = conn.execute(
            "SELECT id FROM favorite WHERE key=?", (key,)).fetchone()
        if row:
            conn.execute("DELETE FROM favorite WHERE key=?", (key,))
            return {"ok": True, "action": "removed"}
        conn.execute(
            "INSERT INTO favorite (key, research_id, kind, payload, created_at)"
            " VALUES (?,?,?,?,?)",
            (key, rid, kind, json.dumps(item, ensure_ascii=False), now()))
    return {"ok": True, "action": "added"}


@router.get("/favorites")
def list_favorites():
    with db() as conn:
        rows = conn.execute(
            "SELECT key, research_id, kind, payload, created_at FROM favorite"
            " ORDER BY id DESC LIMIT 100").fetchall()
    items = []
    for r in rows:
        try:
            payload = json.loads(r["payload"])
        except json.JSONDecodeError:
            continue
        items.append({"key": r["key"], "research_id": r["research_id"],
                      "kind": r["kind"], "item": payload, "created_at": r["created_at"]})
    return {"items": items}
