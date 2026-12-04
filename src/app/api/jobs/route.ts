import { jsonError, jsonOk } from "@/lib/server/api-helpers";
import { queryJobs } from "@/lib/server/data-source";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const sp = url.searchParams;
    const pageRaw = Number(sp.get("page") ?? "1");
    const pageSizeRaw = Number(sp.get("pageSize") ?? "20");

    const result = await queryJobs({
      q: sp.get("q") ?? undefined,
      location: sp.get("location") ?? undefined,
      education: sp.get("education") ?? undefined,
      jobType: sp.get("jobType") ?? undefined,
      salaryRaw: sp.get("salaryRaw") ?? undefined,
      companyId: sp.get("companyId") ?? undefined,
      page: Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1,
      pageSize: Number.isFinite(pageSizeRaw) && pageSizeRaw > 0 ? pageSizeRaw : 20,
    });

    return jsonOk(result.data, result.mode, result.notice);
  } catch (err) {
    return jsonError(
      "JOBS_QUERY_FAILED",
      "查询招聘记录失败，请检查数据源状态。",
      500,
      err instanceof Error ? err.message : undefined
    );
  }
}
