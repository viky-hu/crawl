<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Python 核心代码约定

- 爬虫、数据处理及示例的每一行代码均添加中文注释，解释该行用途。
- `nankai_crawler` 获取公开招聘页；`nankai_data` 只做明确字段的基本规范化和SQLite存储。
- 技能要求和福利待遇保留原文，不添加词典匹配、标签提取或语义推断。
- 请求保持串行、至少3秒间隔、累计预算及失败停止条件，不绕过登录、验证码、403或429。
- 采集结果、数据库、HTML快照、个人联系信息及本地环境文件不提交到Git。

<!-- vnext:start -->
## Deploy with vnext

This project is linked to vnext.

- Project ID: `p_xqop864e27ji`
- Config: `.vnext/config.json`
- Deploy: `vnext deploy`

<!-- vnext:end -->
