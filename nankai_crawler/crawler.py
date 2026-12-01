"""模块八：串起各模块，完成列表→翻页→详情→企业的小规模采集。"""  # 说明当前模块或函数的用途。
import json  # 导入json，用于读写JSON格式数据。
from pathlib import Path  # 从pathlib导入Path，供本模块调用。

from .company import fetch_company_page, parse_company  # 从.company导入fetch_company_page, parse_company，供本模块调用。
from .errors import CrawlError  # 从.errors导入CrawlError，供本模块调用。
from .http import ENTRY, now  # 从.http导入ENTRY, now，供本模块调用。
from .job_detail import fetch_job_page, parse_job_detail  # 从.job_detail导入fetch_job_page, parse_job_detail，供本模块调用。
from .list_page import fetch_list_page, parse_list  # 从.list_page导入fetch_list_page, parse_list，供本模块调用。
from .pagination import parse_pagination  # 从.pagination导入parse_pagination，供本模块调用。
from .robots import check_robots  # 从.robots导入check_robots，供本模块调用。
from .storage import save_results  # 从.storage导入save_results，供本模块调用。
from .text import safe_html  # 从.text导入safe_html，供本模块调用。


def _initial(mode):  # 初始化采集结果。
    return {"mode":mode, "started_at":now(), "status":"running", "list_pages":[],  # 填写在线或离线模式、开始时间、响应或执行状态、列表页结果。
            "jobs":[], "companies":[], "duplicate_ids":[], "unique_list_records":0}  # 填写职位结果列表、企业结果列表、重复职位ID、去重后的列表记录数。


def _source(record):  # 记录来源证据。
    return {"collected_at":record["ended_at"], "request_no":record["request_no"],  # 填写原在线请求的采集时间、原请求编号。
            "response_sha256":record["sha256"]}  # 填写原响应内容哈希。


def crawl(client, output_dir, max_pages=3, max_jobs=5, include_companies=True,  # 串联在线采集流程。
          allow_missing_robots=False, start_url=ENTRY):  # 传入已确认的robots缺失例外和起始列表地址。
    """在线采集。默认只取3页列表、5条详情；参数是本次上限，不是全站采集。"""  # 说明当前模块或函数的用途。
    if max_pages < 1 or max_jobs < 1:  # 页数和详情数量必须为正数，避免无效采集配置。
        raise ValueError("列表页和详情数量至少为1")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
    result = _initial("online")  # 初始化在线采集结果，区分于本地快照回放。
    before = client.count  # 记下开始前累计请求数，结束时据此统计本轮新增尝试。
    try:  # 开始可能发生请求或解析异常的操作，并交给后面的异常处理。
        # 一、访问规则；robots 和业务 GET 计入同一预算。
        result["robots"] = check_robots(client, allow_missing=allow_missing_robots)  # 先检查访问规则，把结果保存在采集摘要中。
        next_url = start_url  # 从指定的招聘列表入口开始翻页。
        visited, records = set(), {}  # 分别建立已访问页集合和按职位ID去重的记录字典。
        for _ in range(max_pages):  # 逐一处理本轮允许访问的列表页次数。
            if next_url is None:  # 页面没有提供下一页链接时结束翻页。
                result["pagination_stop_reason"] = "页面未提供下一页链接"  # 记录本次翻页因源站没有下一页链接而结束。
                break  # 满足停止条件后退出当前循环。
            if next_url in visited:  # 检查分页地址是否已经访问过，避免无限循环。
                raise CrawlError("分页链接形成循环，停止")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
            visited.add(next_url)  # 记录已访问页，防止分页链接形成循环。
            # 二、获取整个列表页；三、从 HTML 提取列表和翻页信息。
            html = fetch_list_page(client, next_url)  # 获取目标页面的整页HTML，实际请求仍由统一客户端限频。
            page_records = parse_list(html, next_url)  # 调用对应解析模块取得本页招聘记录，解析本身不发网络请求。
            page_info = parse_pagination(html, next_url)  # 调用对应解析模块取得本页分页信息，解析本身不发网络请求。
            result["list_pages"].append({"url":next_url, **page_info, "records":page_records,  # 把当前结果追加到result["list_pages"]。
                                         **_source(client.last_record)})  # 把原请求的采集时间、编号和响应哈希附到结果。
            for record in page_records:  # 逐一处理当前页提取的招聘记录。
                if record["source_id"] in records:  # 判断当前职位是否已在其他列表页出现。
                    result["duplicate_ids"].append(record["source_id"])  # 把当前结果追加到result["duplicate_ids"]。
                else:  # 不满足上一个条件时，执行对应的另一条处理分支。
                    records[record["source_id"]] = record  # 用源站ID作为字典键，只保留第一次取得的列表记录。
            result["unique_list_records"] = len(records)  # 更新去重后的职位公告数量，而非简单累加每页条数。
            next_url = page_info["next_url"]  # 使用源页面实际给出的下一页链接继续翻页。
            save_results(result, output_dir)  # 保存已完成的列表、职位、企业和摘要，便于中途停止后复核。
        result.setdefault("pagination_stop_reason", "页面未提供下一页链接" if next_url is None else "达到本次列表页数上限")  # 区分源站不再提供下一页与本轮主动达到页数上限。
        # 四、对去重后的详情链接取整页，再独立解析。
        for record in list(records.values())[:max_jobs]:  # 逐一处理去重后且不超过本次上限的职位记录。
            html = fetch_job_page(client, record["detail_url"])  # 获取目标页面的整页HTML，实际请求仍由统一客户端限频。
            job = parse_job_detail(html, record["detail_url"])  # 调用对应解析模块取得当前招聘详情，解析本身不发网络请求。
            job.update(_source(client.last_record))  # 补充当前记录的来源、状态或统计字段。
            result["jobs"].append(job)  # 把当前结果追加到result["jobs"]。
            save_results(result, output_dir)  # 保存已完成的列表、职位、企业和摘要，便于中途停止后复核。
        # 五、从详情提取的企业链接访问企业；同一企业本轮只请求一次。
        if include_companies:  # 仅在启用企业采集时请求企业详情页。
            seen_companies = set()  # 建立本轮企业ID缓存，避免多个职位重复请求同一企业。
            for job in result["jobs"]:  # 逐一处理已取得的招聘详情。
                if not job["company_url"] or job["company_id"] in seen_companies:  # 跳过没有企业链接或已经采集的企业。
                    continue  # 跳过当前不符合条件或已经处理过的记录，进入下一次循环。
                html = fetch_company_page(client, job["company_url"])  # 获取目标页面的整页HTML，实际请求仍由统一客户端限频。
                company = parse_company(html, job["company_url"])  # 调用对应解析模块取得当前企业资料，解析本身不发网络请求。
                company.update(_source(client.last_record))  # 补充当前记录的来源、状态或统计字段。
                result["companies"].append(company)  # 把当前结果追加到result["companies"]。
                seen_companies.add(job["company_id"])  # 记录已获取企业ID，避免同一企业重复请求。
                save_results(result, output_dir)  # 保存已完成的列表、职位、企业和摘要，便于中途停止后复核。
        result["status"] = "completed_bounded_sample"  # 标记仅完成了设定数量的小规模采集，不代表抓完网站。
        return result  # 返回当前串联在线采集流程的结果。
    except CrawlError as exc:  # 捕获此处声明的异常，记录失败原因并按流程停止或返回错误状态。
        result.update(status="stopped", reason=str(exc))  # 补充当前记录的来源、状态或统计字段。
        raise  # 保留原异常向调用者传递，使采集明确停止。
    finally:  # 无论是否发生异常，都执行资源释放或已有结果保存。
        result.update(ended_at=now(), request_attempts_this_run=client.count-before,  # 补充当前记录的来源、状态或统计字段。
                      request_attempts_cumulative=client.count)  # 同时记录包含历史调查在内的累计请求次数。
        save_results(result, output_dir)  # 保存已完成的列表、职位、企业和摘要，便于中途停止后复核。


def replay(evidence_dir, output_dir):  # 回放本地快照。
    """离线回放已有真实响应；不建立客户端、不发网络请求。"""  # 说明当前模块或函数的用途。
    evidence = Path(evidence_dir)  # 定位已有真实响应快照所在目录，后续仅读取本地文件。
    logs = [json.loads(s) for s in (evidence / "requests.jsonl").read_text(encoding="utf-8").splitlines()]  # 以UTF-8读取本地文件，取得已有请求日志记录。
    by_number = {r["request_no"]:r for r in logs}  # 用请求编号建立索引，把每份快照关联到原始请求日志。
    result = _initial("offline_snapshot_replay")  # 明确将本轮标记为离线解析，不能计作新的在线成功。
    all_ids = set()  # 建立本地列表记录的ID集合，用于检查跨页重复。
    jobs, companies = {}, {}  # 分别按职位ID和企业ID保存快照解析结果。
    for pattern, kind in [("*_list_*_redacted.html", "list"),  # 依次选择列表、招聘详情和企业快照，并标记其类型。
                          ("*_detail_*_redacted.html", "job"),  # 招聘详情快照使用职位详情解析器处理。
                          ("*_company_*_redacted.html", "company")]:  # 企业快照使用企业资料解析器处理。
        for path in sorted(evidence.glob(pattern)):  # 逐一处理匹配当前页面类型的本地快照。
            number = int(path.name.split("_")[0])  # 从快照文件名前缀读取原在线请求编号。
            record = by_number[number]  # 取出该快照对应的原始请求日志记录。
            if record["status"] != 200:  # 只有原在线请求确实返回200的业务快照才进入解析。
                raise CrawlError("离线快照没有对应成功的在线响应记录")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
            html = safe_html(path.read_text(encoding="utf-8"))  # 以UTF-8读取本地文件，取得完整页面HTML。
            url = record["url"]  # 使用原请求地址解析相对链接，避免依据文件名猜URL。
            if kind == "list":  # 对列表快照提取招聘记录及分页信息。
                rows = parse_list(html, url)  # 调用对应解析模块取得rows，解析本身不发网络请求。
                result["list_pages"].append({"url":url, **parse_pagination(html,url),  # 把当前结果追加到result["list_pages"]。
                                             "records":rows, "snapshot":path.name, **_source(record)})  # 填写本页招聘记录、快照文件名。
                for row in rows:  # 逐一处理rows。
                    if row["source_id"] in all_ids:  # 检查职位ID是否已在已有记录中出现。
                        result["duplicate_ids"].append(row["source_id"])  # 把当前结果追加到result["duplicate_ids"]。
                    all_ids.add(row["source_id"])  # 把当前职位ID加入去重集合。
            else:  # 不满足上一个条件时，执行对应的另一条处理分支。
                row = parse_job_detail(html, url) if kind == "job" else parse_company(html, url)  # 调用对应解析模块取得当前记录的字段，解析本身不发网络请求。
                row.update(snapshot=path.name, **_source(record))  # 补充当前记录的来源、状态或统计字段。
                (jobs if kind == "job" else companies)[row["source_id"] if kind == "job" else row["company_id"]] = row  # 按页面类型选择ID去重键，保存最新解析记录。
    if not result["list_pages"] or not jobs or not companies:  # 检查三类快照是否齐全，防止把不完整回放当作验证成功。
        raise CrawlError("快照集合不完整，不能声称通过离线验证")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
    result.update(status="completed_offline_replay", ended_at=now(), unique_list_records=len(all_ids),  # 补充当前记录的来源、状态或统计字段。
                  jobs=list(jobs.values()), companies=list(companies.values()), request_attempts_this_run=0)  # 将去重结果转为列表，并明确本次离线请求数为0。
    save_results(result, output_dir)  # 保存已完成的列表、职位、企业和摘要，便于中途停止后复核。
    return result  # 返回当前回放本地快照的结果。
