import { jsonError, jsonOk } from "@/lib/server/api-helpers";
import { getCrawlStatus } from "@/lib/server/data-source";

export async function GET() {
  try {
    const result = await getCrawlStatus();
    return jsonOk(result.data, result.mode, result.notice);
  } catch (err) {
    return jsonError(
      "CRAWL_STATUS_FAILED",
      "读取采集状态失败。",
      500,
      err instanceof Error ? err.message : undefined
    );
  }
}
