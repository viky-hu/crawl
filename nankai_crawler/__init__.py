"""南开就业平台的小规模采集核心；请求与各类页面解析分别组织。"""  # 说明当前模块或函数的用途。

from .crawler import crawl, replay  # 从.crawler导入crawl, replay，供本模块调用。
from .http import HttpClient  # 从.http导入HttpClient，供本模块调用。

__all__ = ["HttpClient", "crawl", "replay"]  # 声明这个包对外提供的客户端、在线采集和离线验证入口。
