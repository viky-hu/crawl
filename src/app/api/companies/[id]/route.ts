import { jsonError, jsonOk } from "@/lib/server/api-helpers";
import { getCompanyDossier } from "@/lib/server/data-source";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await getCompanyDossier(id);
    if (!result.data) {
      return jsonError("COMPANY_NOT_FOUND", `未找到企业编号为 ${id} 的相关记录。`, 404);
    }
    return jsonOk(result.data, result.mode, result.notice);
  } catch (err) {
    return jsonError(
      "COMPANY_DETAIL_FAILED",
      "读取企业档案失败。",
      500,
      err instanceof Error ? err.message : undefined
    );
  }
}
