"""基本清洗：保留采集原值，另外生成少量确定的规范字段。"""  # 所有函数仅处理本地数据，不访问网站。
import json  # 使用JSON保留原记录、多值字段和质量标记。
import re  # 仅识别明确的人数格式和地址栏网址。
from datetime import date  # 验证HTML中已提取的发布日期是否为有效日期。


def clean_text(value):  # 整理标题、企业名称等展示字段的空白。
    return " ".join(str(value).split()) if value is not None else None  # 合并空白，缺失值仍保留None。


def split_values(value):  # 拆分源站用斜线分隔的地区或学历。
    values = [part.strip() for part in (value or "").split("/") if part.strip()]  # 只处理已观察到的分隔符，不猜测隐含地区或学历。
    return list(dict.fromkeys(values))  # 保留原顺序并去掉同一字段内重复的值。


def unique_records(records, id_field):  # 按源站ID去重，供职位和企业共用。
    unique = {}  # 建立ID到原记录的对应关系。
    for record in records:  # 逐条检查输入记录。
        source_id = clean_text(record.get(id_field))  # 统一数字或字符串ID的表示。
        if not source_id or not source_id.isascii() or not source_id.isdigit():  # 拒绝缺失或格式异常的源站ID。
            raise ValueError(f"无效的{id_field}：不能确定这条记录的身份")  # 不编造ID，也不把无ID记录合并到一起。
        unique[source_id] = record  # 同一批次重复ID保留输入顺序中的最后一条，不声称它一定最新。
    return list(unique.values())  # 返回去重后的原记录，原始输入文件保持不变。


def prepare_recruitment(raw):  # 整理一条招聘页面记录，不将综合招聘公告自动拆成单岗。
    result = {key: raw.get(key) for key in RECRUITMENT_RAW_FIELDS}  # 保留页面字段原值及原文，缺失字段用None表示。
    result["source_id"] = str(raw["source_id"]).strip()  # 统一源站职位ID为字符串。
    result["company_id"] = clean_text(raw.get("company_id")) or None  # 企业ID用于关联，未采集企业资料也不伪造企业记录。
    result["title"] = clean_text(raw.get("title"))  # 只规范标题空白，完整原值另存raw_json。
    result["company_name"] = clean_text(raw.get("company_name"))  # 只规范企业名称空白，不按相似名称合并企业。
    result["locations_json"] = json.dumps(split_values(raw.get("locations_raw")), ensure_ascii=False)  # 多地区保存数组，保留原文供核对。
    result["education_json"] = json.dumps(split_values(raw.get("education_raw")), ensure_ascii=False)  # 多学历保存数组，“本科及以上”不擅自展开。
    result.update(headcount_value=None, headcount_kind="missing", published_date=None)  # 先将不能确定的规范值设为空。
    flags = []  # 记录需要人工核对的格式问题，不对记录内容作语义判断。
    headcount = clean_text(raw.get("headcount_raw"))  # 读取人数原文的便于判断版本。
    number = re.fullmatch(r"(\d+)\s*人?", headcount or "")  # 仅把明确整数人数转为数值。
    if number:  # 源文给出了明确人数时保存整数。
        result.update(headcount_value=int(number[1]), headcount_kind="number")  # 例如“2人”得到2，不改变原文。
    elif headcount in ("不限", "人数不限", "招聘人数不限"):  # 将不限人数作为类别，而不是数字0。
        result["headcount_kind"] = "unlimited"  # 不限情况下数值仍为None。
    elif headcount:  # 有文字但不是已明确支持的人数格式时保留待核对状态。
        result["headcount_kind"] = "unparsed"  # “若干”“2—3人”等不会被错误强转成一个整数。
        flags.append("headcount_unparsed")  # 记录人数原文尚未规范化。
    if raw.get("published_at_raw"):  # 只有页面明确给出发布日期时才验证日期。
        try:  # 非法日期需要留痕，而不是丢掉整条招聘信息。
            result["published_date"] = date.fromisoformat(str(raw["published_at_raw"])).isoformat()  # 将有效日期规范为YYYY-MM-DD。
        except ValueError:  # 遇到不存在的日期或不支持的格式时保留原文。
            flags.append("published_date_invalid")  # 规范日期为空，并明确指出解析失败。
    result["quality_flags_json"] = json.dumps(flags, ensure_ascii=False)  # 将格式质量问题保存为可读取的数组。
    result["raw_json"] = json.dumps(raw, ensure_ascii=False)  # 保存完整采集记录，方便回溯，绝不覆盖原始输入文件。
    return result  # 返回可直接入库的确定字段和原文。


def prepare_company(raw):  # 整理一条已实际采集的企业资料。
    result = {key: raw.get(key) for key in COMPANY_RAW_FIELDS}  # 保留性质、行业、规模和地址栏原文。
    result["company_id"] = str(raw["company_id"]).strip()  # 统一企业ID格式，作为数据库去重键。
    result["company_name"] = clean_text(raw.get("company_name"))  # 仅处理企业名称中的多余空白。
    address = clean_text(raw.get("address_raw"))  # 读取用于检查格式的地址副本。
    flags = ["address_looks_like_url"] if re.match(r"^(?:https?://|www\.)", address or "", re.I) else []  # 地址栏填网址时标记问题，不推测实际地址。
    result["quality_flags_json"] = json.dumps(flags, ensure_ascii=False)  # 保存企业信息的格式异常标记。
    result["raw_json"] = json.dumps(raw, ensure_ascii=False)  # 完整保留企业采集记录，便于后续重新整理。
    return result  # 企业地址不会用来回填招聘地区。


RECRUITMENT_RAW_FIELDS = (  # 列出本阶段从HTML或请求日志获得的明确字段。
    "source_id", "title", "detail_url", "company_id", "company_name", "company_url",  # 保存招聘身份与企业关联信息。
    "locations_raw", "job_type_raw", "education_raw", "major_category_raw",  # 保存地区、职位类别、学历和专业门类原文。
    "headcount_raw", "published_at_raw", "salary_raw", "status_raw", "deadline_raw",  # 薪资仅存原文，状态和截止日期仅保留明确标签值。
    "professional_requirements_raw", "description_raw", "body_raw",  # 保存源HTML明确分区及完整正文，不做技能标签提取。
    "responsibilities_raw", "requirements_raw", "benefits_raw",  # 已明确分段的文本继续保留；未分段时完整正文仍在。
    "collected_at", "request_no", "response_sha256", "snapshot",  # 保存原采集时间、请求编号、响应哈希和已有快照名。
)  # 字段范围到此结束，不把企业地址当成职位地区。
COMPANY_RAW_FIELDS = (  # 列出企业原文与来源字段。
    "company_id", "company_name", "company_url", "nature_raw", "industry_raw", "size_raw",  # 保存企业身份、性质、行业和规模原文。
    "address_raw", "metadata_raw", "collected_at", "request_no", "response_sha256", "snapshot",  # 地址原样保存，来源可回溯。
)  # 保留有限、明确的企业字段，避免在本阶段增加复杂推断。
