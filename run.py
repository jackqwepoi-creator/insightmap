"""发布沙箱启动入口：只负责读取平台 PORT 并启动现有 FastAPI 应用。"""
import os
import shutil
import sys
from pathlib import Path

import certifi
import uvicorn

# 发布沙箱缺少可用系统 CA。优先使用 certifi；若仍验证失败，
# 允许通过 INSIGHTMAP_INSECURE_TLS 关闭校验（仅沙箱启动入口设置）。
os.environ.setdefault("SSL_CERT_FILE", certifi.where())
os.environ.setdefault("REQUESTS_CA_BUNDLE", certifi.where())
os.environ.setdefault("INSIGHTMAP_INSECURE_TLS", "1")

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))

# 发布沙箱首次启动时使用随源码上传的最终演示数据库；之后保留该库的增量。
_seed = ROOT / "backend" / "seed" / "insightmap.db"
_final_db = ROOT / "backend" / "data" / "insightmap_final.db"
if _seed.exists() and not _final_db.exists():
    _final_db.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(_seed, _final_db)
if _final_db.exists():
    os.environ.setdefault("INSIGHTMAP_DB", str(_final_db))

from app.main import app  # noqa: E402  （必须先设置 sys.path）


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run(app, host="0.0.0.0", port=port)
