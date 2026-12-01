"""命令行入口；在线与离线模式必须明确选择。"""  # 说明当前模块或函数的用途。
import argparse  # 导入argparse，用于解析命令行参数。
import json  # 导入json，用于读写JSON格式数据。
import sys  # 导入sys，用于处理入口参数和解释器环境。
from pathlib import Path  # 从pathlib导入Path，供本模块调用。

from .crawler import crawl, replay  # 从.crawler导入crawl, replay，供本模块调用。
from .errors import CrawlError  # 从.errors导入CrawlError，供本模块调用。
from .http import DEFAULT_EVIDENCE, HttpClient, PROJECT_ROOT  # 导入默认本地证据目录、客户端和项目根目录。


def main():  # 运行命令行入口。
    parser = argparse.ArgumentParser(description="南开招聘平台：按模块采集公开页面")  # 创建命令行入口并提供简短用途说明。
    mode = parser.add_mutually_exclusive_group(required=True)  # 要求明确选择在线或离线，且两种模式不能同时开启。
    mode.add_argument("--online", action="store_true", help="真实发起网络请求")  # 配置--online命令行参数。
    mode.add_argument("--offline", action="store_true", help="只解析既有真实快照")  # 配置--offline命令行参数。
    parser.add_argument("--max-pages", type=int, default=3)  # 配置--max-pages命令行参数。
    parser.add_argument("--max-jobs", type=int, default=5)  # 配置--max-jobs命令行参数。
    parser.add_argument("--no-companies", action="store_true")  # 配置--no-companies命令行参数。
    parser.add_argument("--allow-missing-robots", action="store_true", help="使用已讨论确认的 robots 404/410 本轮例外")  # 配置--allow-missing-robots命令行参数。
    parser.add_argument("--evidence", type=Path, default=DEFAULT_EVIDENCE)  # 显式传入快照目录，也可使用当前环境的默认目录。
    parser.add_argument("--output", type=Path)  # 配置--output命令行参数。
    args = parser.parse_args()  # 调用对应解析模块取得命令行参数，解析本身不发网络请求。
    output = args.output or PROJECT_ROOT / "nankai_crawler/output" / ("online" if args.online else "offline")  # 在线与离线使用不同输出目录，避免混淆结果。
    client = None  # 先标记尚未建立会话，便于最后安全释放资源。
    try:  # 开始可能发生请求或解析异常的操作，并交给后面的异常处理。
        if args.offline:  # 根据显式参数选择离线回放，避免意外发出网络请求。
            result = replay(args.evidence, output)  # 只解析既有快照，不创建网络客户端。
        else:  # 不满足上一个条件时，执行对应的另一条处理分支。
            client = HttpClient(snapshot_dir=output / "snapshots")  # 建立共用历史预算的客户端，并指定本轮脱敏快照目录。
            result = crawl(client, output, max_pages=args.max_pages, max_jobs=args.max_jobs,  # 启动在线主流程，并传入列表和详情数量上限。
                           include_companies=not args.no_companies,  # 根据选项决定是否请求企业详情。
                           allow_missing_robots=args.allow_missing_robots)  # 传入本轮已确认的robots缺失试采选项。
        print(json.dumps({"mode":result["mode"], "status":result["status"],  # 输出当前步骤的实际结果，便于查看运行过程。
                          "list_pages":len(result["list_pages"]), "jobs":len(result["jobs"]),  # 填写列表页结果、职位结果列表。
                          "companies":len(result["companies"]),  # 填写企业结果列表。
                          "requests_this_run":result["request_attempts_this_run"],  # 填写requests_this_run。
                          "output":str(output)}, ensure_ascii=False, indent=2))  # 填写output。
        return 0  # 返回成功进程状态码。
    except (CrawlError, ValueError) as exc:  # 捕获此处声明的异常，记录失败原因并按流程停止或返回错误状态。
        print(f"采集停止：{exc}", file=sys.stderr)  # 输出当前步骤的实际结果，便于查看运行过程。
        return 2  # 返回失败进程状态码。
    finally:  # 无论是否发生异常，都执行资源释放或已有结果保存。
        if client:  # 存在会话时关闭连接。
            client.close()  # 关闭会话并释放HTTP连接。


if __name__ == "__main__":  # 仅当本文件作为入口运行时启动程序。
    raise SystemExit(main())  # 运行入口函数，并使用返回值作为进程退出状态。
