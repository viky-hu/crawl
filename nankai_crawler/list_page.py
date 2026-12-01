"""模块四：获取列表整页，或从给定 HTML 提取列表记录。"""  # 说明当前模块或函数的用途。
import re  # 导入re，用于按正则表达式匹配字段。
from urllib.parse import urljoin, urlsplit  # 从urllib.parse导入urljoin, urlsplit，供本模块调用。

from bs4 import BeautifulSoup  # 从bs4导入BeautifulSoup，供本模块调用。

from .company import extract_company_link  # 从.company导入extract_company_link，供本模块调用。
from .errors import ParseError  # 从.errors导入ParseError，供本模块调用。
from .http import BASE  # 从.http导入BASE，供本模块调用。


def fetch_list_page(client, page_url):  # 获取完整列表页面。
    return client.get_html(page_url, label="list")  # 调用统一请求模块获取此类页面的完整脱敏HTML。


def parse_list(html, page_url):  # 解析招聘列表。
    """一条 li 是一条招聘公告记录，不保证是一个单独岗位。"""  # 说明当前模块或函数的用途。
    soup = BeautifulSoup(html, "html.parser")  # 使用Beautiful Soup把HTML解析为可按标签和CSS选择器查找的结构。
    records = []  # 初始化本页招聘列表，用于逐条加入公告记录。
    for item in soup.select(".zl1 > .content > ul > li"):  # 逐一处理招聘列表中的各个公告项。
        anchor = item.select_one(".title1 a[href]")  # 定位当前链接元素，找不到时得到None。
        if anchor is None:  # 当前列表项没有招聘链接时跳过。
            continue  # 跳过当前不符合条件或已经处理过的记录，进入下一次循环。
        url = urljoin(page_url, anchor["href"])  # 把页面中的相对链接转换为可请求的绝对地址。
        match = re.fullmatch(r"/correcruit/content/id/(\d+)\.html", urlsplit(url).path)  # 严格核对页面链接路径格式，并提取其中的源站ID。
        if not match or urlsplit(url).netloc != urlsplit(BASE).netloc:  # 验证详情链接格式及目标域名。
            raise ParseError("列表出现未识别的招聘详情链接")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
        summary = item.select_one(".company")  # 定位列表项中的企业、地区、学历与薪资摘要。
        date = item.select_one(".date")  # 定位发布时间节点，找不到时得到None。
        records.append({"source_id": match[1], "title": anchor.get_text(" ", strip=True),  # 把当前结果追加到招聘公告记录。
                        "detail_url": url, **extract_company_link(item, page_url),  # 填写职位详情地址。
                        "date_raw": date.get_text(" ", strip=True) if date else None,  # 填写列表发布日期原文。
                        "summary_raw": summary.get_text(" ", strip=True) if summary else None})  # 填写列表摘要原文。
    if not records:  # 没有提取到记录时需检查结构，不能默认为正常末页。
        raise ParseError("没有提取到列表记录；不能将结构变化当作正常空页")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
    return records  # 返回本列表页提取到的招聘公告记录。
