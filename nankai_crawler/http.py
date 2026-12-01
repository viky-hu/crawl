"""模块一：只负责 GET 整页、限频、预算、超时、响应检查和日志。"""  # 说明当前模块或函数的用途。
import hashlib  # 导入hashlib，用于计算响应内容哈希。
import json  # 导入json，用于读写JSON格式数据。
import re  # 导入re，用于按正则表达式匹配字段。
import time  # 导入time，用于计算请求间隔并等待。
from datetime import datetime, timedelta, timezone  # 从datetime导入datetime, timedelta, timezone，供本模块调用。
from pathlib import Path  # 从pathlib导入Path，供本模块调用。
from urllib.parse import urlsplit  # 从urllib.parse导入urlsplit，供本模块调用。

import requests  # 导入requests，用于发送HTTP请求。
from bs4 import BeautifulSoup  # 从bs4导入BeautifulSoup，供本模块调用。

from .errors import CrawlError  # 从.errors导入CrawlError，供本模块调用。
from .text import safe_html  # 从.text导入safe_html，供本模块调用。

BASE = "https://career.nankai.edu.cn"  # 设置或更新网站根地址。
ENTRY = BASE + "/correcruit/index.html"  # 设置或更新招聘列表入口。
PROJECT_ROOT = Path(__file__).resolve().parent.parent  # 设置或更新项目根目录。
# 与前轮调查共用日志，不重新计算请求预算。另预留 5 次辅助搜索操作。
LEGACY_EVIDENCE = PROJECT_ROOT / "nankai_probe/evidence"  # 在原调查工作区保留历史请求预算。
DEFAULT_EVIDENCE = LEGACY_EVIDENCE if LEGACY_EVIDENCE.exists() else PROJECT_ROOT / "data/evidence"  # 新克隆仓库将本地证据放入被忽略的数据目录。
DEFAULT_LOG = DEFAULT_EVIDENCE / "requests.jsonl"  # 原工作区继续使用旧日志，新克隆则创建自己的累计日志。


def now():  # 生成北京时间时间戳。
    return datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="milliseconds")  # 返回datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="milliseconds")。


class HttpClient:  # 定义统一的限频HTTP客户端。
    def __init__(self, log_path=DEFAULT_LOG, snapshot_dir=None, interval=3.1,  # 初始化对象参数和状态。
                 limit=45, retries=0):  # 设置累计请求预算及网络异常重试次数。
        if interval < 3 or not 1 <= limit <= 45 or retries not in (0, 1):  # 拒绝低于3秒的间隔、超出本轮预算的设置和无限重试。
            raise ValueError("间隔至少3秒；累计目标站预算至多45次；重试仅可0或1次")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
        self.log_path = Path(log_path)  # 将日志参数转为Path对象，后续读写统一使用该文件。
        self.log_path.parent.mkdir(parents=True, exist_ok=True)  # 按需创建输出目录，目录存在时继续使用。
        self.snapshot_dir = Path(snapshot_dir) if snapshot_dir else None  # 配置可选的脱敏快照目录，未设置时不保存页面快照。
        previous = [json.loads(s) for s in self.log_path.read_text(encoding="utf-8").splitlines()] if self.log_path.exists() else []  # 以UTF-8读取本地文件，取得历史请求记录。
        self.count = len(previous)  # 把历史每次尝试都计入累计预算，包括DNS失败和非200响应。
        self.limit, self.interval, self.retries = limit, interval, retries  # 分别保存累计预算、请求间隔和网络异常重试上限。
        self.last_end = 0.0  # 初始化上次请求时间；没有历史记录时首个请求无需等待。
        if previous:  # 存在历史记录时继承上一请求的时间与累计次数。
            elapsed = max(0, datetime.now().astimezone().timestamp() - datetime.fromisoformat(previous[-1]["ended_at"]).timestamp())  # 计算上一条日志距现在多久，用于重启后继续遵守请求间隔。
            self.last_end = time.monotonic() - elapsed  # 把历史时间换算为当前单调时钟的参考点。
        self.session = requests.Session()  # 创建会话以复用连接，后续所有GET从这里发送。
        self.session.headers["User-Agent"] = "CourseSourceFeasibilityProbe/0.1"  # 设置明确的课程调查请求标识，不伪装成已登录用户。
        self.rules = None  # 在实际检查robots前不假定已经取得有效规则。
        self.policy_checked = False  # 初始化或关闭访问规则检查完成状态。
        self.approved_missing_robots = False  # 初始化或关闭用户已确认的robots缺失试采状态。
        self.last_record = None  # 初始化最近请求日志，获取页面后用它关联来源证据。
        self.stopped = False  # 初始化或关闭客户端停止状态。

    def close(self):  # 关闭HTTP会话。
        self.session.close()  # 关闭Requests会话并释放连接。

    def _request(self, url, policy_request=False):  # 发送受限频和预算控制的GET请求。
        if self.stopped:  # 客户端一旦因访问限制等原因停止，就拒绝继续请求。
            raise CrawlError("客户端已经停止；不再继续请求")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
        if urlsplit(url).scheme != "https" or urlsplit(url).netloc != urlsplit(BASE).netloc:  # 只接受目标站的HTTPS地址，拒绝未核验的域名或协议。
            raise CrawlError("只访问已核验的 HTTPS 目标域名")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
        if not policy_request:  # 业务页面请求必须先经过访问规则检查。
            if not self.policy_checked:  # 尚未检查访问规则时不允许请求业务页面。
                raise CrawlError("请先调用 robots.check_robots()")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
            if not self.approved_missing_robots and (self.rules is None or not self.rules.can_fetch(self.session.headers["User-Agent"], url)):  # 未采用已确认的404例外时，要求robots规则明确允许该URL。
                raise CrawlError("robots 未允许该 URL")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
        for attempt in range(self.retries + 1):  # 逐一处理range(self.retries + 1)。
            if self.count >= self.limit:  # 累计请求数达到上限时停止，不能通过重启客户端重置。
                raise CrawlError(f"累计请求预算已用完：{self.count}/{self.limit}")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
            # 与上一请求完成时刻比较；解析时间也算在间隔中。
            remaining = self.interval - (time.monotonic() - self.last_end)  # 扣除上次请求后已过去的时间，计算还应等待多久。
            while remaining > 0:  # 尚未满足请求间隔时继续等待。
                time.sleep(min(remaining, 30))  # 分段等待，每次最多30秒，最终满足完整的请求间隔。
                remaining = self.interval - (time.monotonic() - self.last_end)  # 扣除上次请求后已过去的时间，计算还应等待多久。
            self.count += 1  # 在真正尝试请求前计数，失败也消耗请求预算。
            row = {"request_no": self.count, "started_at": now(), "method": "GET",  # 填写原请求编号、开始时间、请求方法。
                   "url": url, "attempt": attempt + 1, "status": None, "error": None}  # 填写请求地址、本轮尝试编号、响应或执行状态、异常信息。
            response = None  # 先标记尚未取得响应，避免混淆网络异常与HTTP状态码。
            started = time.monotonic()  # 记下本次请求开始的单调时钟，用于计算耗时。
            try:  # 开始可能发生请求或解析异常的操作，并交给后面的异常处理。
                response = self.session.get(url, timeout=(10, 20), allow_redirects=False)  # 实际发送GET，连接超时10秒、读取超时20秒，不自动跟随跳转。
                row.update(status=response.status_code, bytes=len(response.content),  # 记录HTTP状态码及响应内容字节数。
                           content_type=response.headers.get("Content-Type"),  # 记录响应内容类型，便于检查是否真的返回HTML。
                           location=response.headers.get("Location"),  # 记录服务器给出的跳转地址，本程序不自动跳转。
                           sha256=hashlib.sha256(response.content).hexdigest())  # 计算原始响应字节的SHA-256，供后续复核来源。
                # 只保留 robots 原始响应；业务页随后脱敏再保存。
                if policy_request and self.snapshot_dir:  # 仅在设置了快照目录时保存脱敏页面。
                    self.snapshot_dir.mkdir(parents=True, exist_ok=True)  # 按需创建输出目录，目录存在时继续使用。
                    name = f"{self.count:02d}_robots.bin"  # 按累计请求编号命名robots原始响应快照。
                    (self.snapshot_dir / name).write_bytes(response.content)  # 按原始字节保存响应，不改变其内容。
                    row["snapshot"] = name  # 把robots快照文件名写进对应请求日志。
            except requests.RequestException as exc:  # 捕获此处声明的异常，记录失败原因并按流程停止或返回错误状态。
                row["error"] = f"{type(exc).__name__}: {exc}"  # 保存网络异常类型与信息，失败不伪装成空页面。
            finally:  # 无论是否发生异常，都执行资源释放或已有结果保存。
                self.last_end = time.monotonic()  # 记录本次请求结束时刻，下一次请求从此处计算间隔。
                row.update(ended_at=now(), elapsed_seconds=round(self.last_end - started, 3))  # 补充当前记录的来源、状态或统计字段。
                with self.log_path.open("a", encoding="utf-8") as f:  # 打开当前结果文件，并在代码块结束后自动关闭。
                    f.write(json.dumps(row, ensure_ascii=False) + "\n")  # 将当前记录写成一行JSON并保留中文字符。
                self.last_record = row  # 保留本次请求日志，供解析结果关联采集时间与来源。
            if response is None:  # 未取得HTTP响应时按网络异常处理，不当成访问允许。
                if attempt < self.retries:  # 仅在仍有剩余重试次数时重试网络异常。
                    continue  # 跳过当前不符合条件或已经处理过的记录，进入下一次循环。
                self.stopped = True  # 开启客户端停止状态。
                raise CrawlError("网络请求失败，已记录日志并停止")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
            if response.status_code in (403, 429) or 300 <= response.status_code < 400:  # 遇到拒绝访问、限频或跳转立即停止，不绕过限制。
                self.stopped = True  # 开启客户端停止状态。
                raise CrawlError(f"HTTP {response.status_code}，停止，不绕过或自动跳转")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
            if policy_request and response.status_code in (404, 410):  # 仅把robots请求的404或410交给规则模块判断，业务页面不适用。
                return response  # 返回实际HTTP响应，由调用方继续检查或解析。
            if response.status_code != 200:  # 其他非200状态均作为失败停止，不当作成功页面解析。
                self.stopped = True  # 开启客户端停止状态。
                raise CrawlError(f"HTTP {response.status_code}，停止")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
            return response  # 返回实际HTTP响应，由调用方继续检查或解析。

    def get_html(self, url, label="page"):  # 获取并检查整页HTML。
        """获取整页 HTML；不在这里提取职位或企业字段。"""  # 说明当前模块或函数的用途。
        response = self._request(url)  # 调用统一限频请求函数，实际获取目标页面响应。
        if "html" not in response.headers.get("Content-Type", "").lower():  # 如果响应类型不是HTML，就停止而非交给页面解析器。
            self.stopped = True  # 开启客户端停止状态。
            raise CrawlError("响应类型不是 HTML")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
        response.encoding = "utf-8"  # 已实测目标站响应声明 UTF-8。
        html = response.text  # 读取按响应编码解码后的整页HTML文本。
        soup = BeautifulSoup(html, "html.parser")  # 使用Beautiful Soup把HTML解析为可按标签和CSS选择器查找的结构。
        title = soup.title.get_text(" ", strip=True) if soup.title else ""  # 读取页面标题或职位标题并去掉多余空白。
        if (not soup.html or soup.find("input", {"type": "password"}) or  # 检查是否缺少正常HTML结构，或页面要求输入登录密码。
                re.search(r"登录|验证码|访问受限|访问拒绝|网页不存在|找不到页面|Forbidden|Access denied|Just a moment", title, re.I)):  # 同时检查页面标题是否显示登录、验证码、访问限制或错误。
            self.stopped = True  # 开启客户端停止状态。
            raise CrawlError("非正常公开业务页面，停止")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
        html = safe_html(html)  # 在保存和字段解析前移除个人联系方式及敏感表单值。
        if self.snapshot_dir:  # 仅在设置了快照目录时保存脱敏页面。
            self.snapshot_dir.mkdir(parents=True, exist_ok=True)  # 按需创建输出目录，目录存在时继续使用。
            name = f"{self.count:02d}_{label}_redacted.html"  # 给脱敏HTML快照命名，保留请求编号和页面类别。
            (self.snapshot_dir / name).write_text(html, encoding="utf-8")  # 将当前文本以UTF-8编码写入指定结果文件。
        return html  # 返回完整的脱敏HTML，由调用者选择对应解析模块。
