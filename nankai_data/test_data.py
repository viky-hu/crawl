"""验证基本字段整理与数据库重复导入，不访问网站。"""  # 测试覆盖未知值、原文保留和事务一致性。
import json  # 检查原记录和多值数组是否完整保留。
import sqlite3  # 查询临时数据库中的实际结果。
import tempfile  # 为数据库测试创建独立临时目录。
import unittest  # 使用标准库运行测试，无需新依赖。
from pathlib import Path  # 定位临时数据库文件。

from .cleaning import prepare_company, prepare_recruitment, unique_records  # 导入本地字段处理函数。
from .database import save_database  # 导入SQLite写入函数。


class DataTests(unittest.TestCase):  # 集中检查本阶段明确约定的数据行为。
    def test_raw_text_and_multiple_values(self):  # 验证正文、薪资原文及多地区多学历不会丢失。
        raw = {"source_id": "1", "title": " 数据分析 ", "locations_raw": "北京市 / 湖北省 / 北京市", "education_raw": "本科 / 硕士研究生", "headcount_raw": "2人", "salary_raw": "6000-8000元", "body_raw": "技能要求与福利保持原文。"}  # 构造人工测试记录，不作为网站实际样本。
        row = prepare_recruitment(raw)  # 对人工记录运行字段整理。
        self.assertEqual(json.loads(row["locations_json"]), ["北京市", "湖北省"])  # 多地区保留为数组且去掉字段内重复项。
        self.assertEqual(json.loads(row["education_json"]), ["本科", "硕士研究生"])  # 多学历不会被强行降为最低学历。
        self.assertEqual(row["headcount_value"], 2)  # 明确人数才转整数。
        self.assertEqual(row["salary_raw"], raw["salary_raw"])  # 不推断薪资计薪周期或覆盖薪资原文。
        self.assertEqual(row["body_raw"], raw["body_raw"])  # 不运行技能或福利标签提取。
        self.assertEqual(json.loads(row["raw_json"]), raw)  # 完整原记录可恢复，包括处理前的标题空白。

    def test_uncertain_values_remain_unknown(self):  # 验证人数不限、未支持格式和非法日期不会生成虚假数值。
        unlimited = prepare_recruitment({"source_id": "1", "headcount_raw": "人数不限"})  # 检查明确不限人数的情况。
        self.assertIsNone(unlimited["headcount_value"])  # 不限人数不能被写成零人。
        self.assertEqual(unlimited["headcount_kind"], "unlimited")  # 用独立类别表示不限。
        uncertain = prepare_recruitment({"source_id": "2", "headcount_raw": "2—3人", "published_at_raw": "2026-02-30"})  # 构造范围人数和不存在的日期。
        self.assertIsNone(uncertain["headcount_value"])  # 范围人数不擅自取平均值或端点。
        self.assertIsNone(uncertain["published_date"])  # 非法日期的规范值保持未知。
        self.assertEqual(json.loads(uncertain["quality_flags_json"]), ["headcount_unparsed", "published_date_invalid"])  # 两个问题均留下可复核标记。

    def test_company_address_and_id_deduplication(self):  # 验证异常地址仅标记，同批次按源站ID去重。
        company = prepare_company({"company_id": "1", "address_raw": "www.shining3d.cn"})  # 使用已观察到的地址栏网址形式。
        self.assertEqual(company["address_raw"], "www.shining3d.cn")  # 原地址栏值不被猜测的地理地址替代。
        self.assertEqual(json.loads(company["quality_flags_json"]), ["address_looks_like_url"])  # 网址形式只生成格式问题标记。
        rows = unique_records([{"source_id": "1", "title": "旧输入"}, {"source_id": "1", "title": "后输入"}], "source_id")  # 构造同批次重复ID。
        self.assertEqual([row["title"] for row in rows], ["后输入"])  # 明确保留输入顺序的最后一条。
        with self.assertRaises(ValueError):  # 缺少可靠源站ID时拒绝写入。
            unique_records([{"title": "无ID"}], "source_id")  # 不生成虚假主键。

    def test_sqlite_upsert_and_missing_company_profile(self):  # 验证重复导入不会增加重复行，并允许企业资料尚未采到。
        with tempfile.TemporaryDirectory() as folder:  # 每次测试使用独立数据库，避免改动实际样本库。
            path = Path(folder) / "sample.sqlite3"  # 设置临时数据库文件。
            row = prepare_recruitment({"source_id": "1", "company_id": "99", "title": "第一次"})  # 招聘链接指向尚未采集的企业。
            save_database([row], [], path)  # 先保存招聘页面，不自动生成企业资料。
            row["title"] = "第二次"  # 模拟同一ID随后重新导入。
            counts = save_database([row], [], path)  # 再次导入应更新而非插入第二行。
            self.assertEqual(counts, {"recruitments": 1, "companies": 0, "recruitments_without_company_profile": 1})  # 验证数据库真实数量和缺失企业关联。
            connection = sqlite3.connect(path)  # 打开临时库查询实际保存结果。
            try:  # 查询后必须关闭连接，避免Windows文件占用。
                self.assertEqual(connection.execute("SELECT title FROM recruitments").fetchone()[0], "第二次")  # 验证同一ID的字段确实更新。
            finally:  # 无论断言是否通过都释放数据库资源。
                connection.close()  # 关闭查询连接。
            invalid = dict(row, raw_json=None)  # 构造违反原记录必填约束的数据，检查事务回滚。
            company = prepare_company({"company_id": "99", "company_name": "测试企业"})  # 企业与招聘应属于同一写入事务。
            with self.assertRaises(sqlite3.IntegrityError):  # 招聘写入失败时不得保留本次先写入的企业。
                save_database([invalid], [company], path)  # 验证异常会回滚当前事务。
            connection = sqlite3.connect(path)  # 再次打开临时库核查失败后的状态。
            try:  # 查询结束后仍需释放连接。
                self.assertEqual(connection.execute("SELECT COUNT(*) FROM companies").fetchone()[0], 0)  # 失败事务中的企业没有被单独保存。
            finally:  # 确保测试临时文件可以正常清理。
                connection.close()  # 关闭最后一个数据库连接。


if __name__ == "__main__":  # 直接运行测试模块时才启动测试。
    unittest.main()  # 执行上述本地验证。
