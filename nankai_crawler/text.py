"""公共文本工具：仅整理换行和移除联系方式，不做技能分析或数据清洗。"""  # 说明当前模块或函数的用途。
import re  # 导入re，用于按正则表达式匹配字段。
from bs4 import BeautifulSoup  # 从bs4导入BeautifulSoup，供本模块调用。


def redact_text(text):  # 移除文本中的联系方式。
    text = re.sub(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", "[邮箱已移除]", text)  # 设置或更新当前文本内容。
    text = re.sub(r"(?<!\d)(?:\+?86[- ]?)?1[3-9]\d{9}(?!\d)", "[电话已移除]", text)  # 设置或更新当前文本内容。
    return re.sub(r"(?<!\d)(?:0\d{2,3}[-— ]?)?\d{7,8}(?:[-转]\d{1,6})?(?!\d)", "[电话已移除]", text)  # 返回re.sub(r"(?<!\d)(?:0\d{2,3}[-— ]?)?\d{7,8}(?:[-转]\d{1,6})?(?!\d)", "[电话已移除]", text)。


def safe_html(html):  # 移除HTML中的联系方式和敏感表单值。
    """保存和解析前先脱敏；不执行脚本，不保留隐藏表单值。"""  # 说明当前模块或函数的用途。
    soup = BeautifulSoup(html, "html.parser")  # 使用Beautiful Soup把HTML解析为可按标签和CSS选择器查找的结构。
    for node in list(soup.find_all(["script", "style"])):  # 逐一处理list(soup.find_all(["script", "style"]))。
        node.decompose()  # 从解析树移除该节点及其内容。
    for node in soup.find_all("input"):  # 逐一处理soup.find_all("input")。
        if node.get("type", "").lower() in ("hidden", "password"):  # 识别隐藏项和密码输入项，避免保留其中可能敏感的值。
            node.attrs.pop("value", None)  # 删除隐藏输入项中可能包含敏感信息的值。
    for anchor in list(soup.find_all("a", href=True)):  # 逐一处理list(soup.find_all("a", href=True))。
        if anchor["href"].lower().startswith(("tel:", "mailto:")):  # 识别直接拨号或发邮件的链接，避免保存联系方式。
            anchor.decompose()  # 移除包含直接联系方式的链接节点。
    contact = re.compile(r"联系人|联系电话|联系手机|投递邮箱|电子邮箱|联系邮箱")  # 用明确的联系标签定位不应保留的个人联系信息。
    for node in list(soup.find_all(string=contact)):  # 逐一处理list(soup.find_all(string=contact))。
        if node.parent is None:  # 节点已经被移除时跳过。
            continue  # 跳过当前不符合条件或已经处理过的记录，进入下一次循环。
        # 联系标签可能与姓名/号码分在不同 span；移除完整的小段落。
        parent = node.find_parent(["p", "div"])  # 寻找联系标签所在的小段落，覆盖被多个span拆开的姓名和号码。
        if parent and len(parent.get_text()) < 500:  # 仅对长度受限的小段落整体移除联系信息。
            parent.clear()  # 清空联系信息所在的小段落，避免姓名与号码分在不同节点时漏删。
            parent.append("[联系信息已移除]")  # 用占位说明替代已移除的联系信息。
        else:  # 不满足上一个条件时，执行对应的另一条处理分支。
            node.replace_with("[联系信息已移除]")  # 用处理后的安全文本替换当前HTML节点。
    return redact_text(str(soup))  # 返回再次移除邮箱和电话号码后的HTML文本。


def block_text(node):  # 按段落提取正文。
    """块级换行、行内 span 合并，避免把一个句子切碎。"""  # 说明当前模块或函数的用途。
    if node is None:  # 输入节点不存在时返回未知值。
        return None  # 缺少该值时返回None，避免编造字段内容。
    copy = BeautifulSoup(str(node), "html.parser")  # 使用Beautiful Soup把HTML解析为可按标签和CSS选择器查找的结构。
    for br in copy.find_all("br"):  # 逐一处理正文中的HTML换行标签。
        br.replace_with("\n")  # 把HTML换行标签转换为正文换行符。
    for block in copy.find_all(["p", "div", "li", "tr", "h1", "h2", "h3", "h4"]):  # 逐一处理copy.find_all(["p", "div", "li", "tr", "h1", "h2", "h3", "h4"])。
        block.append("\n")  # 在段落或块级元素后补换行，保留正文结构。
    for cell in copy.find_all(["td", "th"]):  # 逐一处理copy.find_all(["td", "th"])。
        cell.append("\t")  # 在表格单元格后加制表符，避免相邻单元格文字粘连。
    return "\n".join(re.sub(r"[ \t\xa0]+", " ", line).strip()  # 合并非空段落，并保留段落间换行。
                     for line in copy.get_text().splitlines() if line.strip())  # 逐一处理copy.get_text().splitlines() if line.strip())。
