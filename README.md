# 知见地图 InsightMap

> 让复杂问题不再只有一个 AI 答案。

知乎黑客松 S3 · 湾区共创季参赛作品。InsightMap 是 AI 驱动的多观点知识探索与证据关系分析平台：把复杂问题展开为子问题、真实来源、观点、证据、分歧与知识盲区，而不是压缩成一段综合答案。

- 公网 Demo：https://insightmap.app.workbuddy.host/?sharecode=JGSUPFZX75
- 产品说明计划书：见 `PRODUCT_PLAN.md`
- 3 分钟演示脚本：见 `DEMO_3MIN.md`

## 核心能力

- 真实研究流水线：拆解 → 知乎/全网搜索 → 观点 → 证据 → 关系 → 条件化报告
- 动态知识宇宙：六阶段真实数据回放，可暂停/继续/重播/手动切换
- 观点地图：全局关系、聚焦邻域、证据卷宗三层浏览
- 观点对决 Idea Arena：双方证据、共同材料、争议轴、条件化结论，不判胜负
- 知识盲区雷达：已有证据、明显争议、证据不足、条件未验证、尚未回答
- 假设挑战 What If：基于已有材料推演，明确区分真实证据与模型推断
- 多条件决策、多视角、探索路径、证据质量、用户纠错
- PNG 地图导出、Markdown 报告导出
- 一键评委体验与真实研究回放

## 技术栈

- 后端：Python 3.12/3.13 + FastAPI + SQLite
- 前端：React 18 + TypeScript + Vite + Tailwind CSS + React Flow
- 模型与检索：知乎开放平台搜索 / 热榜 / 直答 OpenAI 兼容接口；`zhida-agent` 仅用于辅助解释档位
- 部署：单端口 FastAPI 托管前端静态产物

## 本地运行

```bash
# 1. 配置环境变量
cp backend/.env.example backend/.env
# 编辑 backend/.env，填入 ZHIHU_ACCESS_SECRET

# 2. 安装依赖
python -m pip install -r backend/requirements.txt
cd frontend && npm install --include=dev && npm run build && cd ..

# 3. 构建产物放到后端托管目录
rm -rf backend/static && cp -r frontend/dist backend/static

# 4. 启动
python -m uvicorn --app-dir backend app.main:app --host 127.0.0.1 --port 8088
```

打开 `http://127.0.0.1:8088/`。

数据库默认在 `backend/data/insightmap.db`；首次启动会自动建表。仓库不包含任何真实数据库、用户反馈、收藏或密钥。

## 数据真实性约定

1. 搜索结果原样入库，不改写标题、作者、链接、时间。
2. `source.content_kind` 区分 fulltext 与 snippet，不把摘要当全文。
3. 证据关系五档：直接支持 / 部分支持 / 反驳 / 无关 / 无法判断。
4. 证据状态四档：有材料支持 / 有材料反驳 / 存在争议 / 证据不足。
5. 模型推演与真实材料分开；没有 evidence id 的判断必须标注推演。
6. 失败、429、模型拒答如实展示，不用假数据兜底。
7. 历史研究回放明确标注“非实时检索”。

## 安全

- `.env`、`backend/data`、`backend/seed`、`backend/static`、`node_modules`、截图与备份均不进入版本库。
- 密钥只从环境变量读取，不写入前端、日志或报告。
- SQL 使用参数化查询；React 默认转义；SVG 导出对文本转义。
- 公开部署可设置 `INSIGHTMAP_READONLY=1`：禁止创建/写入，仅允许读取与不落库推演。
- 详见 `SECURITY.md`。

## 目录

```text
backend/
  app/               FastAPI 应用、流水线、模型与搜索客户端
  schema.sql         SQLite 表结构
  requirements.txt
  .env.example
frontend/
  src/               React 页面、地图、卷宗、对决、盲区、报告
  package.json
run.py               发布沙箱启动入口
PRODUCT_PLAN.md      产品说明计划书
DEMO_3MIN.md         3 分钟演示脚本
FINAL_AUDIT_REPORT.md 提交前审查报告
```

## 已知限制

- 未接入知乎 OAuth：当前只有 Access Secret，没有 OAuth app_id/app_key/回调登记；无登录门槛。
- 公开演示为共享数据环境，无用户账户隔离。
- Safari/Firefox 真机未验证；Chrome/Edge 桌面与 390px 移动已通过。
- `zhida-agent` 是辅助解释档位，不是完整多步 Agent。
- 探索路径仅存本机 localStorage，不跨设备恢复。
- 仓库不包含真实研究数据；需配置官方能力后重新研究，或使用公网 Demo。

## 许可

未附带开源许可证。比赛评审可阅读与运行；其他用途请联系作者。
