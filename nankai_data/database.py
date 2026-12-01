"""SQLite存储：只建招聘信息和企业两张表，重复导入按源站ID更新。"""  # 使用Python标准库，无需额外安装数据库服务。
import sqlite3  # 使用内置SQLite数据库驱动。
from pathlib import Path  # 处理数据库文件和目录。

from .cleaning import COMPANY_RAW_FIELDS, RECRUITMENT_RAW_FIELDS  # 与字段整理模块共用字段范围，避免定义重复。

RECRUITMENT_SCHEMA = dict.fromkeys(RECRUITMENT_RAW_FIELDS, "TEXT")  # 默认使用文本存储原文字段。
RECRUITMENT_SCHEMA.update(source_id="TEXT PRIMARY KEY", request_no="INTEGER")  # 源站职位ID用于去重，请求编号存整数。
RECRUITMENT_SCHEMA.update(locations_json="TEXT", education_json="TEXT", headcount_value="INTEGER", headcount_kind="TEXT")  # 保存多值数组和明确人数。
RECRUITMENT_SCHEMA.update(published_date="TEXT", quality_flags_json="TEXT", raw_json="TEXT NOT NULL")  # 保存规范日期、质量标记及原始记录。
COMPANY_SCHEMA = dict.fromkeys(COMPANY_RAW_FIELDS, "TEXT")  # 企业原文同样按文本存储。
COMPANY_SCHEMA.update(company_id="TEXT PRIMARY KEY", request_no="INTEGER", quality_flags_json="TEXT", raw_json="TEXT NOT NULL")  # 企业ID去重并保留来源与原始记录。


def save_database(recruitments, companies, database_path):  # 一次事务内保存两类已整理记录。
    path = Path(database_path)  # 将输入路径转为Path对象。
    path.parent.mkdir(parents=True, exist_ok=True)  # 数据库父目录不存在时自动建立。
    connection = sqlite3.connect(path)  # 连接SQLite文件，首次运行会创建文件。
    try:  # 无论保存是否成功，最后都关闭连接。
        with connection:  # 任意一条写入失败时回滚本次事务，避免只保存一部分数据。
            for table, key, schema, records in (("companies", "company_id", COMPANY_SCHEMA, companies), ("recruitments", "source_id", RECRUITMENT_SCHEMA, recruitments)):  # 先保存企业，再保存招聘页面记录。
                columns = list(schema)  # 按固定字段定义取得列名，列名不来自外部输入。
                definitions = ", ".join(f'"{name}" {kind}' for name, kind in schema.items())  # 生成明确的字段类型与主键定义。
                connection.execute(f'CREATE TABLE IF NOT EXISTS "{table}" ({definitions})')  # 只创建不存在的表，不删除历史记录。
                names = ", ".join(f'"{name}"' for name in columns)  # 为固定列名加引号，避免与SQL关键字混淆。
                placeholders = ", ".join("?" for _ in columns)  # 字段值使用参数绑定，避免拼接原文造成SQL错误。
                updates = ", ".join(f'"{name}"=excluded."{name}"' for name in columns if name != key)  # 重复ID仅更新该条信息，其余记录不受影响。
                statement = f'INSERT INTO "{table}" ({names}) VALUES ({placeholders}) ON CONFLICT("{key}") DO UPDATE SET {updates}'  # 一条语句处理首次写入和重复导入。
                connection.executemany(statement, [tuple(record.get(name) for name in columns) for record in records])  # 批量绑定原文和规范值，不对文本进行额外推断。
            counts = {table: connection.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0] for table in ("recruitments", "companies")}  # 核对库内实际记录数。
            counts["recruitments_without_company_profile"] = connection.execute('SELECT COUNT(*) FROM recruitments r LEFT JOIN companies c ON r.company_id=c.company_id WHERE c.company_id IS NULL').fetchone()[0]  # 未采到企业页时保持缺失，不自动造企业资料。
        return counts  # 返回事务成功后的数据库统计。
    finally:  # 正常结束和异常情况都需要释放数据库资源。
        connection.close()  # 关闭数据库连接，确保文件可被其他程序读取。
