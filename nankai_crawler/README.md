# 南开招聘平台采集核心

> 发布说明：此仓库只包含核心源码，不附带本地 `nankai_probe` 调查材料、HTML快照和输出数据。下文的真实快照数量是原调查记录；新克隆的离线模式需要自己提供快照，相关4项测试在无快照时明确跳过。安装及首次在线运行以仓库根目录README为准。新克隆的累计日志使用 `data/evidence/requests.jsonl`，原调查工作区继续使用已有历史日志。

这是正式采集代码。旧 `nankai_probe` 留作调查证据；本轮只补充代码与现有Notebook的逐行注释，不重编Notebook，也不增加技能分析、预处理或前后端。

## 答辩先按这一条主线阅读

先看 `crawler.py` 的 `crawl()`，只需理解它按顺序调用了哪些模块，再看具体的页面提取函数：

1. `http.py` 的 `get_html()`：用 Requests 获取整页 HTML，请求之间等待至少3秒。
2. `list_page.py` 的 `parse_list()`：从列表页提取标题、职位ID、详情链接和企业链接。
3. `pagination.py` 的 `parse_pagination()`：找到真实的下一页链接，由主循环继续获取下一页；按职位ID去重。
4. `job_detail.py` 的 `parse_job_detail()`：从详情页提取基本信息和目标正文。
5. `company.py` 的 `extract_company_link()`、`parse_company()`：关联企业资料，同一企业本轮只请求一次。
6. `storage.py` 的 `save_results()`：把列表、详情、企业及摘要分别保存。

每个 `fetch_*()` 都是调用同一个请求函数的短封装；每个 `parse_*()` 只解析传入的HTML，不发网络请求。理解这个区别，就能把主流程讲清楚。

`robots.py` 是访问前检查，超时、日志、预算和停止条件是请求模块的保障措施。`test_core.py`、`crawler.py` 中的 `replay()` 以及旧 `nankai_probe` 的Notebook构建脚本属于验证和历史资料，答辩时不必按文件逐一展开。需要说明验证方法时，再介绍真实快照回放与测试结果。

当前已给核心模块、辅助脚本和现有Notebook的代码单元补充逐行中文注释；Notebook保留原有实际输出，尚未改编为课程展示版。阅读时先按上面的主线，不用从历史调查脚本开始读。

每个功能放一个模块，获取 HTML 与解析字段分别用函数表示：

| 文件 | 职责 / 主要函数 |
|---|---|
| `http.py` | `HttpClient.get_html()` 获取整个 HTML；统一 GET、超时、限频、预算、有效性检查、日志及脱敏快照 |
| `robots.py` | `check_robots()` 获取并检查访问规则 |
| `list_page.py` | `fetch_list_page()` 获取列表整页；`parse_list()` 提取标题、ID、详情链接、企业链接及列表原文 |
| `pagination.py` | `parse_pagination()` 提取当前页、下一页、界面末页和真实页码链接 |
| `job_detail.py` | `fetch_job_page()` 获取职位整页；`parse_job_detail()` 提取基本字段和正文 |
| `company.py` | `extract_company_link()` 提取企业 ID/名称/URL；`fetch_company_page()` 获取企业整页；`parse_company()` 提取性质、规模、行业、地址栏 |
| `crawler.py` | `crawl()` 串联分页、职位去重、详情请求与企业去重；`replay()` 离线验证已有真实快照 |
| `text.py` | 联系方式移除、按段落提取正文，不做语义分析 |
| `storage.py` | 保存列表 JSON、职位/企业 JSONL、采集摘要；中途停止也保留已完成部分 |

## 如何使用

在项目根目录打开 PowerShell：

```powershell
python -m pip install -r nankai_crawler/requirements.txt

# 本地验证：不发请求，不消耗网络预算。
python -m nankai_crawler --offline

# 小规模在线：1页列表，最多2条详情；企业按ID去重后获取。
python -m nankai_crawler --online --allow-missing-robots --max-pages 1 --max-jobs 2
```

输出在 `nankai_crawler/output/offline` 或 `output/online`。在线客户端继续使用之前的 `nankai_probe/evidence/requests.jsonl`，已有22次也计入预算。目标站累计上限45，为前序5次辅助搜索查询预留操作预算；不允许通过删日志或另开输出目录重置。不要并发运行。`--max-pages` 和 `--max-jobs` 是本次采样上限，达到即停止，不代表全站抓完。

自动请求间隔至少3.1秒，若 robots 要求更慢则遵守；连接/读取超时10/20秒。默认不自动重试，代码最多允许1次网络异常重试。不自动跟随跳转；遇403/429、登录或验证码停止。`--allow-missing-robots` 只应用于本轮已明确确认的 robots 404/410，不将错误200 HTML、网络故障或业务404当作允许。

## 分开调用，方便后续编写 Notebook

```python
from nankai_crawler.http import HttpClient, ENTRY  # 导入统一请求客户端和招聘列表入口。
from nankai_crawler.robots import check_robots  # 导入访问规则检查函数。
from nankai_crawler.list_page import fetch_list_page, parse_list  # 分别导入获取列表HTML和提取列表记录的函数。
from nankai_crawler.pagination import parse_pagination  # 导入仅解析真实分页链接的函数。
from nankai_crawler.job_detail import fetch_job_page, parse_job_detail  # 分别导入详情页获取和字段解析函数。
from nankai_crawler.company import fetch_company_page, parse_company  # 分别导入企业页获取和资料解析函数。

client = HttpClient()  # 建立统一客户端，继承已有请求日志中的累计预算。
try:  # 无论采集是否成功，最后都关闭会话。
    check_robots(client, allow_missing=True)  # 本轮已确认的有界公开页试采

    html = fetch_list_page(client, ENTRY)    # 获取整个列表HTML
    records = parse_list(html, ENTRY)        # 只解析列表，不发请求
    pages = parse_pagination(html, ENTRY)    # 只解析翻页链接

    detail_url = records[0]["detail_url"]  # 取列表中第一条记录的真实详情地址。
    html = fetch_job_page(client, detail_url)  # 请求这条招聘详情的完整HTML。
    job = parse_job_detail(html, detail_url)  # 在本地提取详情字段及企业链接。

    if job["company_url"]:  # 仅当详情明确给出企业链接时继续获取企业资料。
        html = fetch_company_page(client, job["company_url"])  # 请求完整企业页HTML。
        company = parse_company(html, job["company_url"])  # 从企业页中解析性质、行业、规模和地址原文。

    if pages["next_url"]:  # 页面提供下一页链接时才继续，不自行猜页码。
        next_html = fetch_list_page(client, pages["next_url"])  # 按源站真实链接获取下一页HTML。
finally:  # 正常结束或异常退出时都执行资源释放。
    client.close()  # 关闭Requests会话并释放连接。
```

上述示例会真实请求；看流程即可，不必同时重复运行命令行和示例。所有 `parse_*()` 是本地解析函数，换成已保存HTML也可调用。企业地址仅保留为 `address_raw`，不当作职位地点；单个公告可能含多个岗位。薪资、学历、人数均保留原文，状态/截止日期只从明确标签取得，正文分段仅识别明确标题，其他格式保留完整正文等待预处理。无下一页链接时停止；不猜第51页。没有搜索POST，也没有Selenium。

## 本轮验证

已离线回放真实快照：4个列表页、10条详情、3家企业；这一轮核心代码验证新增网络请求为0。8项测试通过，覆盖正文排除推荐岗位、实际末页、异常企业布局、跨页去重及企业请求去重、限频、403停止、累计预算和异常robots响应。

```powershell
python -m unittest nankai_crawler.test_core -v
```

测试仅使用本地快照和模拟响应，不访问网站。在线整条流程本轮未重新运行；前轮成功在线访问的快照用于验证当前解析模块。
