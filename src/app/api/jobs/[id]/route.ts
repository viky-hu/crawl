import { jsonError, jsonOk } from "@/lib/server/api-helpers";
import { getJobById } from "@/lib/server/data-source";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await getJobById(id);
    if (!result.data) {
      return jsonError("JOB_NOT_FOUND", `未找到源站编号为 ${id} 的招聘记录。`, 404);
    }
    return jsonOk(result.data, result.mode, result.notice);
  } catch (err) {
    return jsonError(
      "JOB_DETAIL_FAILED",
      "读取招聘详情失败。",
      500,
      err instanceof Error ? err.message : undefined
    );
  }
}
