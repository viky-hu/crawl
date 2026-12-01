"""模块三：提取企业链接、获取企业整页、解析企业资料。"""  # 说明当前模块或函数的用途。
import re  # 导入re，用于按正则表达式匹配字段。
from urllib.parse import urljoin, urlsplit  # 从urllib.parse导入urljoin, urlsplit，供本模块调用。

from bs4 import BeautifulSoup  # 从bs4导入BeautifulSoup，供本模块调用。

from .errors import ParseError  # 从.errors导入ParseError，供本模块调用。
from .http import BASE  # 从.http导入BASE，供本模块调用。


def extract_company_link(node, page_url):  # 提取企业ID和链接。
    """供列表与详情共用；只接受真实 company/index/id 链接。"""  # 说明当前模块或函数的用途。
    if node is None:  # 输入节点不存在时返回未知值。
        return {"company_id": None, "company_name": None, "company_url": None}  # 填写企业ID、企业名称、企业详情地址。
    for anchor in node.select(".company a[href]"):  # 逐一处理企业信息区域的真实链接。
        url = urljoin(page_url, anchor["href"])  # 把页面中的相对链接转换为可请求的绝对地址。
        match = re.fullmatch(r"/company/index/id/(\d+)\.html", urlsplit(url).path)  # 严格核对页面链接路径格式，并提取其中的源站ID。
        if match and urlsplit(url).netloc == urlsplit(BASE).netloc:  # 仅接受格式正确且属于目标站的企业链接。
            return {"company_id": match[1], "company_name": anchor.get_text(" ", strip=True).strip("【】"),  # 填写企业ID、企业名称。
                    "company_url": url}  # 填写企业详情地址。
    return {"company_id": None, "company_name": None, "company_url": None}  # 填写企业ID、企业名称、企业详情地址。


def fetch_company_page(client, company_url):  # 获取完整企业页面。
    return client.get_html(company_url, label="company")  # 调用统一请求模块获取此类页面的完整脱敏HTML。


def parse_company(html, page_url):  # 解析企业资料。
    soup = BeautifulSoup(html, "html.parser")  # 使用Beautiful Soup把HTML解析为可按标签和CSS选择器查找的结构。
    top = soup.select_one(".zl1 > .content > .top")  # 定位页面基本信息区域，找不到时得到None。
    match = re.fullmatch(r"/company/index/id/(\d+)\.html", urlsplit(page_url).path)  # 严格核对页面链接路径格式，并提取其中的源站ID。
    if top is None or match is None or not top.select_one(".title1") or not top.select_one(".company"):  # 核验企业ID、标题和基本信息区均存在，否则停止解析。
        raise ParseError("未找到已验证的企业页结构")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
    title = top.select_one(".title1")  # 定位页面标题或职位标题，找不到时得到None。
    name = "".join(title.find_all(string=True, recursive=False)).strip()  # 只读取标题节点的直接文本，避免把“给我留言”按钮混入企业名称。
    meta = top.select_one(".company")  # 定位企业基本信息节点，找不到时得到None。
    raw = "".join(meta.find_all(string=True, recursive=False)).strip()  # 读取企业元信息的直接文本，将其与子段落中的地址分开。
    fields = [s.strip() for s in raw.split("|")]  # 按竖线拆分企业性质、行业、规模和浏览量，并去掉两端空白。
    if len(fields) != 4 or not fields[3].startswith("浏览量"):  # 核验企业元信息仍为已观察的四段结构。
        raise ParseError("企业性质/行业/规模布局变化，请检查页面")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
    address = meta.find("p", recursive=False)  # 定位企业信息块中的地址栏段落；该栏可能错误填写网址。
    return {"company_id": match[1], "company_name": name, "company_url": page_url,  # 填写企业ID、企业名称、企业详情地址。
            "nature_raw": fields[0] or None, "industry_raw": fields[1] or None,  # 填写企业性质原文、企业行业原文。
            "size_raw": fields[2] or None,  # 填写企业规模原文。
            "address_raw": address.get_text(" ", strip=True) if address else None,  # 填写企业地址栏原文。
            "metadata_raw": raw}  # 填写企业基本信息原文。
