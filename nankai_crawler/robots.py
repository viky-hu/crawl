"""模块二：检查 robots；与获取业务页分开。"""  # 说明当前模块或函数的用途。
import re  # 导入re，用于按正则表达式匹配字段。
from urllib.robotparser import RobotFileParser  # 从urllib.robotparser导入RobotFileParser，供本模块调用。

from .errors import CrawlError  # 从.errors导入CrawlError，供本模块调用。
from .http import BASE  # 从.http导入BASE，供本模块调用。


def check_robots(client, allow_missing=False):  # 检查网站访问规则。
    """只有本轮明确获准的 404/410 可继续；错误 200 HTML、超时等均停止。"""  # 说明当前模块或函数的用途。
    client.policy_checked = False  # 先撤销旧的检查完成状态，避免复用过期判断。
    client.approved_missing_robots = False  # 先清除旧的robots缺失试采状态。
    response = client._request(BASE + "/robots.txt", policy_request=True)  # 实际请求robots.txt；该请求也遵守间隔并消耗累计预算。
    text = response.content.decode("utf-8-sig", errors="replace")  # 按UTF-8读取规则正文，兼容文件开头的BOM。
    result = {"url": BASE + "/robots.txt", "status": response.status_code,  # 填写请求地址、响应或执行状态。
              "content": text, "rules_available": False}  # 填写robots实际响应正文、是否取得有效robots规则。
    if response.status_code in (404, 410):  # 404或410表示规则文件不存在，另行核对本轮是否已确认试采。
        if not allow_missing:  # 未启用本轮已确认的缺失规则例外时保持停止。
            raise CrawlError("robots 不存在；未启用本轮已确认的有界试采例外")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
        client.policy_checked = True  # 标记本次访问规则检查已经完成。
        client.approved_missing_robots = True  # 记录用户已确认的本轮robots缺失试采条件。
        return result  # 返回当前检查网站访问规则的结果。
    if "<html" in text.lower() or "<!doctype" in text.lower() or not re.search(r"(?im)^\s*User-agent\s*:", text):  # 排除错误HTML及没有User-agent声明的异常规则响应。
        client.stopped = True  # 将客户端标记为停止，防止后续再发业务请求。
        raise CrawlError("robots 响应不是可辨识规则，不能按允许处理")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
    rules = RobotFileParser()  # 建立标准库robots规则解析器。
    rules.parse(text.splitlines())  # 按行解析实际获取的robots规则，而不是假造Allow条目。
    client.rules = rules  # 把已解析规则交给客户端，供每次业务请求检查。
    delays = [float(s) for s in re.findall(r"(?im)^\s*Crawl-delay\s*:\s*(\d+(?:\.\d+)?)\s*$", text)]  # 补充识别小数形式的Crawl-delay，保守遵守更慢的间隔。
    client.interval = max([client.interval, float(rules.crawl_delay(client.session.headers["User-Agent"]) or 0)] + delays)  # 在默认间隔和网站声明间隔中选择最长值。
    rate = rules.request_rate(client.session.headers["User-Agent"])  # 取得适用于本次User-Agent的访问速率限制。
    if rate:  # 网站声明请求速率时采用更慢的等待间隔。
        client.interval = max(client.interval, rate.seconds / rate.requests)  # 把请求速率换算成每次间隔，并继续选择更慢的值。
    client.policy_checked = True  # 标记本次访问规则检查已经完成。
    result["rules_available"] = True  # 在结果中标记此次确实取得了可解析规则。
    return result  # 返回当前检查网站访问规则的结果。
