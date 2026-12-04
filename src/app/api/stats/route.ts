import { jsonError, jsonOk } from "@/lib/server/api-helpers";
import { queryStats } from "@/lib/server/data-source";

export async function GET(request: Request) {
  try {
    const sp = new URL(request.url).searchParams;
    const result = await queryStats({
      location: sp.get("location") ?? undefined,
      education: sp.get("education") ?? undefined,
      jobType: sp.get("jobType") ?? undefined,
      salaryRaw: sp.get("salaryRaw") ?? undefined,
    });
    return jsonOk(result.data, result.mode, result.notice);
  } catch (err) {
    return jsonError(
      "STATS_QUERY_FAILED",
      "聚合统计查询失败。",
      500,
      err instanceof Error ? err.message : undefined
    );
  }
}
