# Crawl

前端项目使用 Next.js 16 App Router、React 19、TypeScript 5、Tailwind CSS 4、GSAP 3 和 `@gsap/react`。依赖由 pnpm 10.6.1 管理，需要 Node.js 20.9 或更高版本。

## 本地开发

```bash
pnpm install --frozen-lockfile
pnpm dev
```

开发页面运行在 <http://localhost:3000>。首页入口是 `src/app/page.tsx`，`@/` 指向 `src/`。

## 检查和构建

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm start
```

## Python 采集、基本处理与存储

核心代码放在两个独立目录，与现有前端并列：

- `nankai_crawler/`：Requests获取页面、列表与真实分页链接提取、招聘详情提取、企业链接与企业资料提取、按ID去重和JSONL保存。
- `nankai_data/`：地区和学历多值整理、明确人数和日期规范化、原文保留、SQLite存储。

代码逐行带中文注释。技能要求、福利和薪资先保留原文，不做技能分类或薪酬推断。当前招聘记录的单位是源站页面，综合招聘简章不自动拆成多个职位。

### 安装与小规模运行

以下命令在仓库根目录的PowerShell中执行，推荐Python 3.11及以上，本地验证使用Python 3.14.3：

```powershell
python -m venv .venv # 创建本地Python虚拟环境。
./.venv/Scripts/python.exe -m pip install -r requirements.txt # 安装Requests和Beautiful Soup。
./.venv/Scripts/python.exe -m nankai_crawler --online --max-pages 1 --max-jobs 2 # 先检查robots，再按限制采集公开页面。
```

默认在robots检查异常或缺失时停止。仅在已经确认允许小规模试采、且robots明确返回404/410时，可使用以下选项；200错误HTML、超时、403/429不适用：

```powershell
./.venv/Scripts/python.exe -m nankai_crawler --online --allow-missing-robots --max-pages 1 --max-jobs 2 # 使用明确确认后的robots缺失例外，限量采集。
./.venv/Scripts/python.exe -m nankai_data --input nankai_crawler/output/online # 本地整理采集结果并存入SQLite，不发请求。
```

请求间隔至少3.1秒，遵守网站更慢要求；连接和读取超时分别为10秒、20秒。默认不自动重试，拒绝访问、验证码、登录和跳转会停止。累计目标站尝试上限45次，日志默认保存于 `data/evidence/requests.jsonl`；不得通过删日志或重建输出目录规避预算。原调查工作区若存在历史 `nankai_probe/evidence`，则继续使用该目录中的累计日志。

采集输出在 `nankai_crawler/output/online/`；整理结果和数据库在 `nankai_data/output/`，数据库名为 `recruitment.sqlite3`，包含 `recruitments`、`companies` 两张表。以上结果均被Git忽略。

### 本地测试

```powershell
./.venv/Scripts/python.exe -m unittest nankai_data.test_data nankai_crawler.test_core -v # 使用临时数据库和模拟响应验证，不访问招聘网站。
```

新克隆中有8项不依赖真实快照的测试可运行；另4项依赖原调查HTML快照的测试会明确标为跳过。原调查工作区具备快照时12项均可运行。仓库不附带招聘样本、数据库、HTML快照、调查Notebook或考核文件。

持有原调查快照时可额外运行离线回放：

```powershell
./.venv/Scripts/python.exe -m nankai_crawler --offline --evidence D:/your-local-evidence # 使用自己保存的真实快照目录，本步骤不发网络请求。
```

模块说明详见 [采集核心](nankai_crawler/README.md) 和 [数据整理与存储](nankai_data/README.md)。
