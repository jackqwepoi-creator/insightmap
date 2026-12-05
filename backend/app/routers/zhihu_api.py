"""官方能力直通接口：热榜与检索自检。所有数据均为知乎开放平台真实返回。"""
from fastapi import APIRouter, HTTPException, Query

from ..zhihu import hot_list, zhihu_search, global_search, ZhihuError

router = APIRouter(tags=["zhihu"])


@router.get("/hot")
def get_hot(limit: int = Query(8, ge=1, le=30)):
    """知乎热榜，供首页『热门探索问题』使用。失败时如实返回错误，不用假数据兜底。"""
    try:
        return {"ok": True, "items": hot_list(limit), "source": "知乎热榜 · 实时获取"}
    except ZhihuError as exc:
        return {"ok": False, "items": [], "error": str(exc)}


@router.get("/search/preview")
def search_preview(
    q: str = Query(min_length=2, max_length=100),
    scope: str = Query("zhihu", pattern="^(zhihu|web)$"),
    count: int = Query(5, ge=1, le=10),
):
    """单次真实检索预览，用于验证链路与人工抽查来源。"""
    try:
        items = zhihu_search(q, count) if scope == "zhihu" else global_search(q, count)
    except ZhihuError as exc:
        raise HTTPException(502, f"检索失败：{exc}")
    return {
        "ok": True,
        "query": q,
        "scope": scope,
        "count": len(items),
        "items": items,
        "disclaimer": "以上为检索平台真实返回结果，相关不等于支持某一观点，请点击链接自行核实。",
    }
