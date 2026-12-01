"""采集错误：访问受限或结构异常都应明确停止，而不是返回空结果。"""  # 说明当前模块或函数的用途。


class CrawlError(RuntimeError):  # 定义需要停止采集时使用的异常类型。
    pass  # 沿用父异常类的默认行为，无需额外处理。


class ParseError(CrawlError):  # 定义页面结构不符合预期时使用的解析异常。
    pass  # 沿用父异常类的默认行为，无需额外处理。
