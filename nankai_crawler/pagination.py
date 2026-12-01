"""模块五：只提取页面真实提供的分页链接，不凭空构造页码 URL。"""  # 说明当前模块或函数的用途。
import re  # 导入re，用于按正则表达式匹配字段。
from urllib.parse import urljoin, urlsplit  # 从urllib.parse导入urljoin, urlsplit，供本模块调用。

from bs4 import BeautifulSoup  # 从bs4导入BeautifulSoup，供本模块调用。

from .errors import ParseError  # 从.errors导入ParseError，供本模块调用。
from .http import BASE  # 从.http导入BASE，供本模块调用。


def parse_pagination(html, page_url):  # 解析分页链接。
    soup = BeautifulSoup(html, "html.parser")  # 使用Beautiful Soup把HTML解析为可按标签和CSS选择器查找的结构。
    current = soup.select_one(".current")  # 定位当前页码元素，找不到时得到None。
    if current is None or not current.get_text(strip=True).isdigit():  # 当前页码不存在或非数字时停止自动翻页。
        raise ParseError("未找到当前页码，不能自动继续翻页")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
    links = []  # 初始化页面实际给出的分页链接列表。
    next_url = last_url = None  # 默认没有下一页和末页地址，只有找到真实链接时才填写。
    for anchor in soup.select("a.num[href], a.next[href], a.end[href], a.prev[href]"):  # 逐一处理soup.select("a.num[href], a.next[href], a.end[href], a.prev[href]")。
        url = urljoin(page_url, anchor["href"])  # 把页面中的相对链接转换为可请求的绝对地址。
        if (urlsplit(url).netloc != urlsplit(BASE).netloc or  # 核对分页链接仍属于目标网站。
                not re.fullmatch(r"/correcruit/index/p/\d+\.html", urlsplit(url).path)):  # 核对分页路径符合已实际验证的格式，避免误跟随其他链接。
            raise ParseError("出现尚未验证的分页链接格式")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
        links.append({"text": anchor.get_text(" ", strip=True), "url": url})  # 把当前结果追加到实际分页链接清单。
        if "next" in anchor.get("class", []):  # 判断此链接是否为下一页按钮。
            next_url = url  # 保存带next样式的真实下一页地址。
        if "end" in anchor.get("class", []):  # 判断此链接是否为界面末页按钮。
            last_url = url  # 保存带end样式的界面末页地址。
    return {"current_page": int(current.get_text(strip=True)), "next_url": next_url,  # 填写当前页码、下一页地址。
            "last_url": last_url, "links": links}  # 填写界面末页地址、页面真实提供的分页链接。
