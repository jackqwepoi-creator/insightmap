# 安全说明

## 不进入版本库的内容

- `.env`、任何 API Key / Access Secret
- `backend/data/*.db`、`backend/seed/*.db`、WAL/SHM 文件
- 用户收藏、反馈、研究历史数据库
- 截图、录屏、备份、发布产物 `.genie`
- 前端 `node_modules` 与构建产物 `dist/`

## 密钥

只通过环境变量 `ZHIHU_ACCESS_SECRET` 注入。密钥不进入前端构建，不写入日志，不出现在报告与截图。

## 数据

公网 Demo 使用共享演示数据库，没有账户隔离；请勿输入个人信息。公开部署建议设置：

```bash
INSIGHTMAP_READONLY=1
```

只读模式会拒绝创建研究与写入操作，保留读取与不落库推演。

## 输入与查询

- SQL 使用参数化查询。
- React 默认转义用户文本。
- PNG 导出对 SVG 文本做 XML 转义。
- 反馈内容只作为复核依据，不自动改变事实数据。

## 已知边界

- 无用户认证和权限系统；sharecode 不是身份认证。
- 无文件上传入口。
- 未接入知乎 OAuth。
