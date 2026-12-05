"""运行配置。所有密钥只从环境变量读取，绝不写入代码或仓库。

本地开发可选择把环境变量写进 backend/.env（已 gitignore）；
dotenv 只把文件中的键注入进程环境，且不覆盖真实环境变量。
部署平台应直接注入环境变量，不需要 .env 文件。
"""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent   # backend/
load_dotenv(BASE_DIR / ".env")                      # 文件不存在时静默跳过
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = Path(os.getenv("INSIGHTMAP_DB", DATA_DIR / "insightmap.db"))
SCHEMA_PATH = BASE_DIR / "schema.sql"

# 知乎数据开放平台（developer.zhihu.com）
ZHIHU_SECRET = os.getenv("ZHIHU_ACCESS_SECRET", "").strip()
ZHIHU_BASE = os.getenv("ZHIHU_BASE", "https://developer.zhihu.com/api/v1/content")

# 模型能力：复用知乎直答的 OpenAI 兼容接口（2026-12-01 实测通过）
# 档位：zhida-fast-1p5（快速） / zhida-thinking-1p5（深度思考） / zhida-agent（智能体多步检索）
LLM_BASE = os.getenv("INSIGHTMAP_LLM_BASE", "https://developer.zhihu.com/v1/chat/completions")
LLM_MODEL = os.getenv("INSIGHTMAP_LLM_MODEL", "zhida-fast-1p5")
LLM_MODEL_DEEP = os.getenv("INSIGHTMAP_LLM_MODEL_DEEP", "zhida-thinking-1p5")
# 直答与检索共用同一个 Access Secret，无需单独的 LLM Key
LLM_KEY = ZHIHU_SECRET

CORS_ORIGINS = [o for o in os.getenv(
    "INSIGHTMAP_CORS", "http://localhost:5173,http://127.0.0.1:5173"
).split(",") if o]


def capability_status() -> dict:
    """如实汇报能力可用性，供首页与 /api/health 展示。"""
    has_secret = bool(ZHIHU_SECRET)
    return {
        "zhihu_search": has_secret,
        "zhihu_global_search": has_secret,
        "hot_list": has_secret,
        "zhida": has_secret,
        "llm": bool(LLM_BASE and LLM_KEY and LLM_MODEL),
        "notes": [] if has_secret else ["未配置 ZHIHU_ACCESS_SECRET，检索与分析功能均不可用"],
    }
