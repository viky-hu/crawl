"""核心行为验证：真实快照回放＋模拟网络边界；不会访问网站。"""  # 说明当前模块或函数的用途。
import json  # 导入json，用于读写JSON格式数据。
import tempfile  # 导入tempfile，用于创建隔离的临时测试目录。
import unittest  # 导入unittest，用于运行本地行为测试。
from pathlib import Path  # 从pathlib导入Path，供本模块调用。
from unittest.mock import Mock, patch  # 从unittest.mock导入Mock, patch，供本模块调用。

import requests  # 导入requests，用于发送HTTP请求。

from .company import parse_company  # 从.company导入parse_company，供本模块调用。
from .crawler import crawl, replay  # 从.crawler导入crawl, replay，供本模块调用。
from .errors import CrawlError, ParseError  # 从.errors导入CrawlError, ParseError，供本模块调用。
from .http import BASE, ENTRY, PROJECT_ROOT, HttpClient  # 从.http导入BASE, ENTRY, PROJECT_ROOT, HttpClient，供本模块调用。
from .job_detail import parse_job_detail  # 从.job_detail导入parse_job_detail，供本模块调用。
from .pagination import parse_pagination  # 从.pagination导入parse_pagination，供本模块调用。
from .robots import check_robots  # 从.robots导入check_robots，供本模块调用。

EVIDENCE = PROJECT_ROOT / "nankai_probe/evidence"  # 原调查工作区的真实快照不会随核心源码公开上传。
HAS_SNAPSHOTS = all((EVIDENCE / name).exists() for name in ("requests.jsonl", "07_detail_117292_redacted.html", "10_list_p50_redacted.html", "21_company_23762_redacted.html"))  # 无快照的新克隆跳过真实响应回放测试，其余模拟测试照常运行。


def response(status, body="", content_type="text/html; charset=utf-8"):  # 构造测试用HTTP响应。
    value = requests.Response()  # 设置或更新当前提取值。
    value.status_code = status  # 设置或更新value.status_code。
    value._content = body.encode("utf-8")  # 设置或更新value._content。
    value.headers["Content-Type"] = content_type  # 设置或更新value.headers['Content-Type']。
    return value  # 返回构造的响应对象或模拟时钟当前值。


class Clock:  # 定义不需要真实等待的测试时钟。
    def __init__(self):  # 初始化对象参数和状态。
        self.value = 100.0  # 设置或更新模拟时钟的当前值。

    def monotonic(self):  # 返回测试时钟。
        return self.value  # 返回模拟时钟的当前值。

    def sleep(self, seconds):  # 推进模拟时钟。
        # 浮点时钟也应有最小推进量，避免无限等待舍入后的极小余数。
        self.value += max(seconds, 0.001)  # 设置或更新模拟时钟的当前值。


class CoreTests(unittest.TestCase):  # 集中验证核心采集行为，不访问目标网站。
    @unittest.skipUnless(HAS_SNAPSHOTS, "本地真实快照未随源码发布")  # 核心仓库不包含采集快照，缺失时明确标为跳过。
    def test_real_snapshot_replay_never_calls_network(self):  # 验证真实快照回放不会发起网络请求。
        with tempfile.TemporaryDirectory() as folder, patch("requests.Session.get", side_effect=AssertionError("离线模式不应发请求")):  # 建立隔离的临时测试目录，并临时替换网络或时钟依赖。
            result = replay(EVIDENCE, folder)  # 设置或更新本次采集或解析结果。
            self.assertEqual((len(result["list_pages"]), len(result["jobs"]), len(result["companies"])), (4,10,3))  # 比较实际值与预期值是否一致。
            self.assertEqual(result["request_attempts_this_run"], 0)  # 比较实际值与预期值是否一致。
            self.assertIn("120887", result["duplicate_ids"])  # 确认应保留的字段或内容已包含在结果中。
            self.assertEqual(result["unique_list_records"], 79)  # 比较实际值与预期值是否一致。

    @unittest.skipUnless(HAS_SNAPSHOTS, "本地真实快照未随源码发布")  # 仅在持有原始调查快照的环境核验该样例。
    def test_detail_excludes_recommended_jobs_and_keeps_company_link(self):  # 验证详情正文排除推荐岗位且保留企业关联。
        html = (EVIDENCE / "07_detail_117292_redacted.html").read_text(encoding="utf-8")  # 以UTF-8读取本地文件，取得完整页面HTML。
        row = parse_job_detail(html, BASE + "/correcruit/content/id/117292.html")  # 调用对应解析模块取得当前记录的字段，解析本身不发网络请求。
        self.assertEqual(row["title"], "数据分析")  # 比较实际值与预期值是否一致。
        self.assertEqual(row["company_id"], "30598")  # 比较实际值与预期值是否一致。
        self.assertEqual(row["education_raw"], "本科 / 硕士研究生")  # 比较实际值与预期值是否一致。
        self.assertNotIn("雅思教师", row["body_raw"])  # 确认不应采集的内容没有混入结果。
        self.assertIn("Python", row["requirements_raw"])  # 确认应保留的字段或内容已包含在结果中。
        self.assertIsNone(row["deadline_raw"])  # 确认未知字段保持None。

    @unittest.skipUnless(HAS_SNAPSHOTS, "本地真实快照未随源码发布")  # 不把缺失快照误报成解析成功或代码失败。
    def test_actual_last_page_has_no_next_link(self):  # 验证实际界面末页没有下一页链接。
        html = (EVIDENCE / "10_list_p50_redacted.html").read_text(encoding="utf-8")  # 以UTF-8读取本地文件，取得完整页面HTML。
        page = parse_pagination(html, BASE + "/correcruit/index/p/50.html")  # 调用对应解析模块取得page，解析本身不发网络请求。
        self.assertEqual(page["current_page"], 50)  # 比较实际值与预期值是否一致。
        self.assertIsNone(page["next_url"])  # 确认未知字段保持None。

    @unittest.skipUnless(HAS_SNAPSHOTS, "本地真实快照未随源码发布")  # 本地证据存在时才核验企业快照。
    def test_company_does_not_replace_address_with_job_location(self):  # 验证企业地址原文与职位地区分开保存。
        html = (EVIDENCE / "21_company_23762_redacted.html").read_text(encoding="utf-8")  # 以UTF-8读取本地文件，取得完整页面HTML。
        company = parse_company(html, BASE + "/company/index/id/23762.html")  # 调用对应解析模块取得当前企业资料，解析本身不发网络请求。
        self.assertEqual(company["address_raw"], "www.shining3d.cn")  # 比较实际值与预期值是否一致。
        self.assertNotIn("locations_raw", company)  # 确认不应采集的内容没有混入结果。
        with self.assertRaises(ParseError):  # 预期下面操作抛出指定异常，确认失败场景会明确停止。
            parse_company(html.replace("浏览量：", "未知字段："), company["company_url"])  # 人为改变企业布局，验证解析器会报错而非默默错列。

    def test_requests_wait_then_stop_permanently_on_403(self):  # 验证请求间隔和遇403后不再请求。
        clock = Clock()  # 设置或更新模拟请求间隔的测试时钟。
        with tempfile.TemporaryDirectory() as folder, patch("nankai_crawler.http.time.monotonic", clock.monotonic), patch("nankai_crawler.http.time.sleep", clock.sleep):  # 建立隔离的临时测试目录，并临时替换网络或时钟依赖。
            client = HttpClient(log_path=Path(folder)/"log.jsonl")  # 设置或更新限频HTTP客户端。
            client.session.get = Mock(side_effect=[response(404), response(403)])  # 设置或更新client.session.get。
            check_robots(client, allow_missing=True)  # 在模拟响应下执行访问规则检查，不访问真实网站。
            with self.assertRaises(CrawlError):  # 预期下面操作抛出指定异常，确认失败场景会明确停止。
                client.get_html(ENTRY)  # 尝试读取列表页，用模拟响应核验停止状态。
            self.assertGreaterEqual(clock.value-100, 3.1-1e-8)  # 确认时间间隔达到最低要求。
            with self.assertRaises(CrawlError):  # 预期下面操作抛出指定异常，确认失败场景会明确停止。
                client.get_html(ENTRY)  # 尝试读取列表页，用模拟响应核验停止状态。
            self.assertEqual(client.session.get.call_count, 2)  # 比较实际值与预期值是否一致。
            self.assertEqual(client.count, 2)  # 比较实际值与预期值是否一致。
            client.close()  # 关闭会话并释放HTTP连接。

    def test_budget_survives_client_restart(self):  # 验证重建客户端仍计入历史预算。
        with tempfile.TemporaryDirectory() as folder:  # 建立隔离的临时测试目录，并临时替换网络或时钟依赖。
            path = Path(folder)/"log.jsonl"  # 设置或更新当前文件路径。
            row = {"ended_at":"2026-01-01T00:00:00+08:00"}  # 填写结束时间。
            path.write_text(json.dumps(row)+"\n",encoding="utf-8")  # 将当前文本以UTF-8编码写入指定结果文件。
            client = HttpClient(log_path=path,limit=1)  # 设置或更新限频HTTP客户端。
            client.session.get = Mock()  # 设置或更新client.session.get。
            with self.assertRaises(CrawlError):  # 预期下面操作抛出指定异常，确认失败场景会明确停止。
                check_robots(client,allow_missing=True)  # 在测试中核验规则检查失败或预算用尽时会停止。
            client.session.get.assert_not_called()  # 确认没有实际调用网络请求函数。
            client.close()  # 关闭会话并释放HTTP连接。

    def test_abnormal_200_robots_never_grants_permission(self):  # 验证异常200机器人规则响应不会放行。
        with tempfile.TemporaryDirectory() as folder:  # 建立隔离的临时测试目录，并临时替换网络或时钟依赖。
            client = HttpClient(log_path=Path(folder)/"log.jsonl")  # 设置或更新限频HTTP客户端。
            client.session.get = Mock(return_value=response(200,"<html><title>错误页面</title></html>"))  # 设置或更新client.session.get。
            with self.assertRaises(CrawlError):  # 预期下面操作抛出指定异常，确认失败场景会明确停止。
                check_robots(client,allow_missing=True)  # 在测试中核验规则检查失败或预算用尽时会停止。
            self.assertFalse(client.policy_checked)  # 确认不应启用的访问状态仍为关闭。
            self.assertFalse(client.approved_missing_robots)  # 确认不应启用的访问状态仍为关闭。
            client.close()  # 关闭会话并释放HTTP连接。

    def test_pipeline_deduplicates_list_jobs_and_company_requests(self):  # 验证跨页职位去重和同企业仅请求一次。
        # 人工构造的调度输入，只核验流程；不是在线采集样本。
        source = {"ended_at":"2026-12-01T16:00:00+08:00", "request_no":1, "sha256":"test-only"}  # 设置或更新代码单元源码或来源信息。
        client = Mock(count=0,last_record=source)  # 设置或更新限频HTTP客户端。
        company_url = BASE + "/company/index/id/1.html"  # 设置或更新企业详情页地址。
        one = {"source_id":"1", "detail_url":BASE + "/correcruit/content/id/1.html"}  # 设置或更新人工构造的第一条调度测试记录。
        two = {"source_id":"2", "detail_url":BASE + "/correcruit/content/id/2.html"}  # 设置或更新人工构造的第二条调度测试记录。
        detail = lambda html,url: {"source_id":url.split("/")[-1].split(".")[0], "company_id":"1", "company_url":company_url}  # 设置或更新人工构造的详情解析函数。
        with (tempfile.TemporaryDirectory() as folder,  # 建立隔离的临时测试目录，并临时替换网络或时钟依赖。
                patch("nankai_crawler.crawler.check_robots", return_value={"status":404}),  # 临时替换此项网络或解析依赖，仅用于验证调度行为。
                patch("nankai_crawler.crawler.fetch_list_page", return_value="synthetic"),  # 临时替换此项网络或解析依赖，仅用于验证调度行为。
                patch("nankai_crawler.crawler.parse_list", side_effect=[[one],[one,two]]),  # 临时替换此项网络或解析依赖，仅用于验证调度行为。
                patch("nankai_crawler.crawler.parse_pagination", side_effect=[{"next_url":ENTRY+"?second"},{"next_url":None}]),  # 临时替换此项网络或解析依赖，仅用于验证调度行为。
                patch("nankai_crawler.crawler.fetch_job_page", return_value="synthetic") as fetch_job,  # 临时替换此项网络或解析依赖，仅用于验证调度行为。
                patch("nankai_crawler.crawler.parse_job_detail", side_effect=detail),  # 临时替换此项网络或解析依赖，仅用于验证调度行为。
                patch("nankai_crawler.crawler.fetch_company_page", return_value="synthetic") as fetch_company,  # 临时替换此项网络或解析依赖，仅用于验证调度行为。
                patch("nankai_crawler.crawler.parse_company", return_value={"company_id":"1"})):  # 临时替换此项网络或解析依赖，仅用于验证调度行为。
            result = crawl(client,folder,max_pages=3,max_jobs=5,allow_missing_robots=True)  # 设置或更新本次采集或解析结果。
            self.assertEqual(fetch_job.call_count,2)  # 比较实际值与预期值是否一致。
            self.assertEqual(fetch_company.call_count,1)  # 比较实际值与预期值是否一致。
            self.assertEqual(result["duplicate_ids"],["1"])  # 比较实际值与预期值是否一致。
            self.assertEqual(result["pagination_stop_reason"],"页面未提供下一页链接")  # 比较实际值与预期值是否一致。


if __name__ == "__main__":  # 仅当本文件作为入口运行时启动程序。
    unittest.main()  # 启动标准库测试运行器，执行本文件的测试用例。
