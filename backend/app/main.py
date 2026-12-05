"""知见地图 InsightMap —— 后端入口。"""
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import CORS_ORIGINS, capability_status, DB_PATH
from .db import init_db
from . import cache
from .routers import research, health, zhihu_api


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    try:
        n = cache.backfill()      # 为历史已完成研究补建缓存
        if n:
            print(f"[cache] 已为 {n} 条历史研究建立缓存")
    except Exception as exc:      # 回填失败不应阻止服务启动
        print(f"[cache] 回填失败: {exc}")
    yield


app = FastAPI(
    title="知见地图 InsightMap API",
    description="帮助用户看清复杂问题中的不同观点、证据与分歧",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

READ_ONLY = os.getenv("INSIGHTMAP_READONLY") == "1"


@app.middleware("http")
async def public_read_only_guard(request: Request, call_next):
    """公开演示部署可设 INSIGHTMAP_READONLY=1：只允许读，阻止数据被写入。"""
    if READ_ONLY and request.method not in ("GET", "HEAD", "OPTIONS"):
        path = request.url.path
        # 只读演示：禁止写库/创建研究；允许不落库的条件推演与辅助解释。
        computational = path.endswith("/whatif") or path.endswith("/assist")
        if path.startswith("/api") and not computational:
            return JSONResponse(
                {"detail": "当前为公开只读演示环境，不接收写入操作。请在本地版本体验完整交互。"},
                status_code=403,
            )
    return await call_next(request)

app.include_router(health.router, prefix="/api")
app.include_router(research.router, prefix="/api")
app.include_router(zhihu_api.router, prefix="/api")


# ── 生产托管：构建后的前端由后端统一提供，部署时单端口即可 ──
DIST = Path(__file__).resolve().parent.parent / "static"
@app.get("/api/meta")
def meta():
    return {
        "name": "知见地图 InsightMap",
        "slogan": "让复杂问题不再只有一个 AI 答案。",
        "capabilities": capability_status(),
        "db": str(DB_PATH),
        "read_only": READ_ONLY,
    }


# ── 生产托管：必须放在所有 API 路由之后，否则通配路由会截获 /api/* ──
if DIST.is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{full_path:path}")
    async def spa(full_path: str):
        # 非 API 请求统一回退到 SPA 入口，让前端路由接管
        if full_path.startswith("api"):
            return JSONResponse({"detail": "Not Found"}, status_code=404)
        candidate = DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(DIST / "index.html")
else:
    # 开发模式：未构建前端时提示访问前端 dev server
    @app.get("/")
    async def dev_hint():
        return {
            "name": "知见地图 InsightMap API",
            "hint": "前端未构建。请在 frontend/ 目录运行 npm run dev 后访问 "
                    "http://127.0.0.1:5173",
            "docs": "/docs",
        }
