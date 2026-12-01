"""本地处理入口：读取采集JSONL，整理确定字段，保存SQLite和整理后的JSONL。"""  # 这里没有HTTP请求。
import argparse  # 读取输入、输出目录参数。
import json  # 读取采集数据和写入处理结果。
from pathlib import Path  # 组织输入输出文件路径。

from .cleaning import prepare_company, prepare_recruitment, unique_records  # 导入独立的基础字段整理函数。
from .database import save_database  # 导入SQLite存储函数。


def read_jsonl(path):  # 读取一份采集JSONL文件。
    with path.open(encoding="utf-8") as stream:  # 按UTF-8读取，并在读取结束后自动关闭文件。
        return [json.loads(line) for line in stream if line.strip()]  # 一行读取一条记录，跳过空行。


def main():  # 串联本地清洗和数据库写入。
    parser = argparse.ArgumentParser(description="只处理招聘确定字段，技能与福利保留原文")  # 为入口提供用途说明。
    parser.add_argument("--input", type=Path, required=True, help="包含jobs.jsonl和companies.jsonl的采集输出目录")  # 明确指定数据来源，避免误选历史数据。
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parent / "output")  # 默认将整理结果保存在本模块的输出目录。
    args = parser.parse_args()  # 读取命令行参数。
    original_jobs = read_jsonl(args.input / "jobs.jsonl")  # 读取采集得到的招聘页面原记录。
    original_companies = read_jsonl(args.input / "companies.jsonl")  # 读取已采集的企业原记录。
    recruitments = [prepare_recruitment(row) for row in unique_records(original_jobs, "source_id")]  # 按职位ID去重并整理确定字段。
    companies = [prepare_company(row) for row in unique_records(original_companies, "company_id")]  # 按企业ID去重并整理企业资料。
    args.output.mkdir(parents=True, exist_ok=True)  # 建立本次处理输出目录，原输入文件保持原样。
    counts = save_database(recruitments, companies, args.output / "recruitment.sqlite3")  # 将两类结果写入同一个SQLite文件。
    for name, records in (("recruitments", recruitments), ("companies", companies)):  # 另外保存可直接查看的规范字段JSONL。
        with (args.output / f"{name}.jsonl").open("w", encoding="utf-8") as stream:  # 输出与采集源文件分开，不覆盖原始输入。
            for row in records:  # 逐条导出本次整理结果。
                stream.write(json.dumps(row, ensure_ascii=False) + "\n")  # 每条记录占一行并保留中文。
    source_summary = args.input / "summary.json"  # 尝试读取采集阶段对在线或离线模式的记录。
    source_mode = json.loads(source_summary.read_text(encoding="utf-8")).get("mode", "unknown") if source_summary.exists() else "unknown"  # 未提供模式时保持未知，不称为在线采集。
    summary = {"input_mode": source_mode, "new_network_requests": 0, "input_recruitments": len(original_jobs), "input_companies": len(original_companies)}  # 明确本轮只做本地处理。
    summary.update(imported_recruitments=len(recruitments), imported_companies=len(companies), duplicate_recruitments=len(original_jobs)-len(recruitments), duplicate_companies=len(original_companies)-len(companies))  # 记录输入去重及导入数量。
    summary["database_counts"] = counts  # 保存库内实际数量和缺失企业资料的记录数。
    summary["database_path"] = str((args.output / "recruitment.sqlite3").resolve())  # 给出可直接定位的数据库文件路径。
    (args.output / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")  # 保存本次处理摘要，方便复核。
    print(json.dumps(summary, ensure_ascii=False, indent=2))  # 显示实际执行结果，不能把离线处理说成新增在线采集。


if __name__ == "__main__":  # 仅作为命令行模块运行时启动处理。
    main()  # 调用本地处理入口。
