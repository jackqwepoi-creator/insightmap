"""健康检查：只报告真实状态，不做任何假装。"""
from fastapi import APIRouter
from ..config import capability_status, DB_PATH
from ..db import db

router = APIRouter(tags=["health"])


@router.get("/health")
def health():
    db_ok = False
    research_count = 0
    try:
        with db() as conn:
            research_count = conn.execute("SELECT COUNT(*) FROM research").fetchone()[0]
        db_ok = True
    except Exception as exc:      # pragma: no cover
        return {"status": "error", "db_ok": False, "error": str(exc)}

    caps = capability_status()
    return {
        "status": "ok",
        "db_ok": db_ok,
        "db_path": str(DB_PATH),
        "research_count": research_count,
        "capabilities": caps,
        # 只有检索与模型都就绪，研究流程才真正可跑
        "research_ready": caps["zhihu_search"] and caps["llm"],
    }
