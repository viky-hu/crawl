# Crawl · 南开校招推送平台

南开大学公开校招信息采集、确定字段规范化与求职推送展示系统。

- **前端栈**：Next.js 16 App Router、React 19、TypeScript 5、Tailwind CSS 4、GSAP 3 与 `@gsap/react`，支持 Vinext + Cloudflare 构建与部署；依赖由 `pnpm 10.6.1` 管理，需要 `Node.js >= 20.9.0`。
- **数据底座**：Python `nankai_crawler`（合规有界采集）与 `nankai_data`（确定字段清洗 + SQLite 存储），严格保留技能要求、职责、福利与薪资原文。

---

## 前端页面与接口结构

前端代码位于 `src/`（`@/` 指向 `src/`），采用薄路由 + `features/` 业务模块 + 同源 BFF API 架构：

| 路由 / 目录 | 用途 |
|---|---|
| `/`（`src/app/page.tsx`） | 入口页 |
| `/heron` | 开屏 / 品牌引导体验页 |
| `/jobs` | 校招推送台（本地求职订阅、组合检索筛选、按日时间轴与即时检视） |
| `/jobs/[id]` | 岗位独立精读页（完整原文、质量标记与采集溯源） |
| `/insights` | 行情与雇主洞察（诚实样本口径、薪资/地区/类别/月份分布、雇主排行） |
| `/companies/[id]` | 雇主档案与在库招聘列表 |
| `/shortlist` | 本地待投清单与进度追踪（支持 Markdown / CSV / JSON 导出） |
| `/pipeline` | 采集与数据工坊（预算水位、5 步管道、清洗对照质检） |
| `/api/*` | 同源 BFF 接口：`jobs`、`jobs/[id]`、`companies/[id]`、`stats`、`crawl/status`、`crawl/runs`、`pipeline/samples` |

### 数据源加载机制

服务端数据适配层（`src/lib/server/data-source.ts`）按以下顺序读取本地数据：

1. 优先检查环境变量 `CRAWL_SQLITE_PATH` 指定的 SQLite 路径，否则读取 `nankai_data/output/recruitment.sqlite3`；
2. 预算日志优先读取 `nankai_probe/evidence/requests.jsonl` 或 `data/evidence/requests.jsonl`；
3. 当本地尚未生成 SQLite 数据库时，自动回退至内置演示数据（`src/lib/server/demo-fixtures.ts`），以便纯前端直接预览与开发。

---

## 本地开发与构建

### Next.js 标准模式

```bash
pnpm install --frozen-lockfile
pnpm dev
```

开发服务默认运行在 <http://localhost:3000>。

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm start
```

### Vinext / Cloudflare 模式

```bash
pnpm dev:vinext    # 本地 Vite 开发服务（默认端口 3001）
pnpm build:vinext  # 构建 Vinext 产物
pnpm start:vinext  # 本地预览构建产物
pnpm deploy:vinext # 部署至 Cloudflare
```

---

## Python 采集、基本处理与存储

核心代码放在两个独立目录，与前端并列：

- `nankai_crawler/`：Requests 获取页面、列表与真实分页链接提取、招聘详情提取、企业链接与企业资料提取、按 ID 去重和 JSONL 保存。
- `nankai_data/`：地区和学历多值整理、明确人数和日期规范化、原文保留、SQLite 存储。

代码逐行带中文注释。技能要求、福利和薪资保留原文，不做技能分类或薪酬推断。当前招聘记录的单位是源站页面，综合招聘简章不自动拆成多个职位。

### 安装与小规模运行

以下命令在仓库根目录的 PowerShell 中执行，推荐 Python 3.11 及以上，本地验证使用 Python 3.14.3：

```powershell
python -m venv .venv # 创建本地Python虚拟环境。
./.venv/Scripts/python.exe -m pip install -r requirements.txt # 安装Requests和Beautiful Soup。
./.venv/Scripts/python.exe -m nankai_crawler --online --max-pages 1 --max-jobs 2 # 先检查robots，再按限制采集公开页面。
```

默认在 robots 检查异常或缺失时停止。仅在已经确认允许小规模试采、且 robots 明确返回 404/410 时，可使用以下选项；200 错误 HTML、超时、403/429 不适用：

```powershell
./.venv/Scripts/python.exe -m nankai_crawler --online --allow-missing-robots --max-pages 1 --max-jobs 2 # 使用明确确认后的robots缺失例外，限量采集。
./.venv/Scripts/python.exe -m nankai_data --input nankai_crawler/output/online # 本地整理采集结果并存入SQLite，不发请求。
```

请求间隔至少 3.1 秒，遵守网站更慢要求；连接和读取超时分别为 10 秒、20 秒。默认不自动重试，拒绝访问、验证码、登录和跳转会停止。累计目标站尝试上限 45 次，日志默认保存于 `data/evidence/requests.jsonl`；不得通过删日志或重建输出目录规避预算。原调查工作区若存在历史 `nankai_probe/evidence`，则继续使用该目录中的累计日志。

采集输出在 `nankai_crawler/output/online/`；整理结果和数据库在 `nankai_data/output/`，数据库名为 `recruitment.sqlite3`，包含 `recruitments`、`companies` 两张表。以上结果及本地环境文件均被 Git 忽略。

### 本地测试

```powershell
./.venv/Scripts/python.exe -m unittest nankai_data.test_data nankai_crawler.test_core -v # 使用临时数据库和模拟响应验证，不访问招聘网站。
```

新克隆中有 8 项不依赖真实快照的测试可运行；另 4 项依赖原调查 HTML 快照的测试会明确标为跳过。原调查工作区具备快照时 12 项均可运行。仓库不附带招聘样本、数据库、HTML 快照、调查 Notebook 或考核文件。

持有原调查快照时可额外运行离线回放：

```powershell
./.venv/Scripts/python.exe -m nankai_crawler --offline --evidence D:/your-local-evidence # 使用自己保存的真实快照目录，本步骤不发网络请求。
```

---

## 文档索引

- [前端架构与体验构想](docs/前端架构与体验构想.md)
- [前端基本功能构想](前端基本功能构想.md)
- [采集核心说明](nankai_crawler/README.md)
- [数据整理与存储说明](nankai_data/README.md)
