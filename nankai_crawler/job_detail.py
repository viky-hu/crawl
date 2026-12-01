"""模块六：获取招聘详情整页，解析基本信息与目标正文。"""  # 说明当前模块或函数的用途。
import re  # 导入re，用于按正则表达式匹配字段。
from urllib.parse import urlsplit  # 从urllib.parse导入urlsplit，供本模块调用。

from bs4 import BeautifulSoup  # 从bs4导入BeautifulSoup，供本模块调用。

from .company import extract_company_link  # 从.company导入extract_company_link，供本模块调用。
from .errors import ParseError  # 从.errors导入ParseError，供本模块调用。
from .text import block_text  # 从.text导入block_text，供本模块调用。


def fetch_job_page(client, detail_url):  # 获取完整招聘详情页面。
    return client.get_html(detail_url, label="job")  # 调用统一请求模块获取此类页面的完整脱敏HTML。


def parse_job_detail(html, page_url):  # 解析招聘详情。
    soup = BeautifulSoup(html, "html.parser")  # 使用Beautiful Soup把HTML解析为可按标签和CSS选择器查找的结构。
    top = soup.select_one(".zl1 > .content > .top")  # 定位页面基本信息区域，找不到时得到None。
    match = re.fullmatch(r"/correcruit/content/id/(\d+)\.html", urlsplit(page_url).path)  # 严格核对页面链接路径格式，并提取其中的源站ID。
    if top is None or match is None or not top.select_one(".title1 a"):  # 基本信息区、职位ID或标题缺失时，说明页面结构不符合已验证格式。
        raise ParseError("未找到已验证的招聘详情结构")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
    properties = {}  # 建立标签到原文的字典，用于按“工作地域”“学历要求”等名称取值。
    for node in top.select(".zpxx"):  # 逐一处理基本信息区的各个标签节点。
        value = node.get_text(" ", strip=True)  # 读取当前提取值并去掉多余空白。
        if "：" in value:  # 只拆分带中文冒号的标签行，忽略其他页面文字。
            key, text = value.split("：", 1)  # 只按第一个冒号拆成字段名和字段原文，保留后续文本。
            properties[key.strip()] = text.strip()  # 分别去掉字段名和原文两端空白，再保存对应关系。
    date = top.select_one(".date")  # 定位发布时间节点，找不到时得到None。
    published = re.search(r"发布时间\s*[：:]\s*(\d{4}-\d{2}-\d{2})", date.get_text()) if date else None  # 用正则表达式提取发布时间匹配结果。
    salary = top.select_one(".title1 p")  # 定位薪资原文节点，找不到时得到None。
    title = top.select_one(".title1 a").get_text(" ", strip=True)  # 提取职位标题文字，并合并标题内部文本节点。
    # 正文仅取 zpnr；底部推荐职位、导航和企业侧栏不属于这个岗位。
    body = block_text(soup.select_one(".zl1 > .content > .zpnr"))  # 仅提取目标正文并整理段落换行，排除推荐职位和导航。
    if not body:  # 未找到有效职位正文时报告解析失败。
        raise ParseError("详情正文缺失，需人工检查")  # 抛出明确异常，避免把失败或未知状态当作有效采集结果。
    result = {"source_id": match[1], "title": title, "detail_url": page_url,  # 填写源站职位ID、职位标题、职位详情地址。
              **extract_company_link(top, page_url),  # 把企业ID、名称与详情地址合并到招聘记录。
              "locations_raw": properties.get("工作地域"),  # 填写职位地区原文。
              "job_type_raw": properties.get("职位类别"),  # 填写职位类别原文。
              "education_raw": properties.get("学历要求"),  # 填写学历要求原文。
              "major_category_raw": properties.get("专业门类"),  # 填写专业门类原文。
              "headcount_raw": properties.get("招聘人数"),  # 填写招聘人数原文。
              "published_at_raw": published[1] if published else None,  # 填写发布时间原文。
              "salary_raw": salary.get_text(" ", strip=True) if salary else None,  # 填写薪资原文。
              "status_raw": properties.get("招聘状态"), "deadline_raw": properties.get("截止时间"),  # 填写明确展示的招聘状态、明确展示的截止时间。
              "body_raw": body}  # 填写完整目标正文。
    section_fields = {"专业要求": "professional_requirements_raw", "职位描述": "description_raw"}  # 仅提取HTML中明确标注的原文区域。
    result.update({field: None for field in section_fields.values()})  # 未展示的区域保持未知，不根据正文内容猜测。
    for section in soup.select(".zl1 > .content > .zpnr > div"):  # 逐个检查正文区的直接子块，避免提取嵌套内容两次。
        label = section.find("p", class_="tit", recursive=False)  # 定位源HTML给出的分区标签。
        content = section.find("div", recursive=False)  # 定位该标签对应的原文容器。
        if label is None or content is None:  # 只处理同时具有明确标签和原文容器的区域。
            continue  # 其他正文布局仍完整保留在body_raw中。
        name = label.get_text(strip=True).strip("* ：:")  # 去掉标题装饰，取得“专业要求”或“职位描述”。
        if name in section_fields:  # 仅保存本次已经核对过的两类HTML分区。
            result[section_fields[name]] = block_text(content)  # 保留该区域原文，不生成技能或福利标签。
    # 只按明确标题尝试分段；没有标题就保留 None 和完整正文，留待预处理。
    headings = {"responsibilities_raw": "岗位职责", "requirements_raw": "任职要求", "benefits_raw": "福利待遇"}  # 列出本次能明确识别的正文标题及对应输出字段。
    for field, heading in headings.items():  # 逐一处理需要按标题提取的正文分段。
        found = re.search(r"(?:^|\n)" + heading + r"\s*[:：]?\s*\n(.*?)(?=\n(?:岗位职责|任职要求|福利待遇)\s*[:：]?\s*\n|\Z)", body, re.S)  # 用正则表达式提取正文分段匹配结果。
        result[field] = found[1].strip() if found else None  # 有明确标题才保存分段内容；未识别时保留None。
    return result  # 返回当前解析招聘详情的结果。
