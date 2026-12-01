"""模块七：只保存采集结果；不在这里清洗、分析或访问网络。"""  # 说明当前模块或函数的用途。
import json  # 导入json，用于读写JSON格式数据。
from pathlib import Path  # 从pathlib导入Path，供本模块调用。


def save_results(result, output_dir):  # 保存采集结果。
    folder = Path(output_dir)  # 将输出目录转为Path，便于组织结果文件。
    folder.mkdir(parents=True, exist_ok=True)  # 按需创建输出目录，目录存在时继续使用。
    (folder / "list_pages.json").write_text(json.dumps(result["list_pages"], ensure_ascii=False, indent=2), encoding="utf-8")  # 将当前文本以UTF-8编码写入指定结果文件。
    for key in ("jobs", "companies"):  # 逐一处理("jobs", "companies")。
        with (folder / f"{key}.jsonl").open("w", encoding="utf-8") as f:  # 打开当前结果文件，并在代码块结束后自动关闭。
            for row in result[key]:  # 逐一处理当前类型下的各条结果。
                f.write(json.dumps(row, ensure_ascii=False) + "\n")  # 将当前记录写成一行JSON并保留中文字符。
    summary = {k:v for k,v in result.items() if k not in ("list_pages", "jobs", "companies")}  # 从结果中取出摘要字段，详细数据另存独立文件。
    summary.update(list_page_count=len(result["list_pages"]), job_count=len(result["jobs"]),  # 补充当前记录的来源、状态或统计字段。
                   company_count=len(result["companies"]))  # 将已提取企业数量补充到摘要，便于核对样本规模。
    (folder / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")  # 将当前文本以UTF-8编码写入指定结果文件。
