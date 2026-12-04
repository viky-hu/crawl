import { jsonError, jsonOk } from "@/lib/server/api-helpers";
import { startCrawlRun } from "@/lib/server/data-source";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      mode?: string;
      maxPages?: number;
      maxJobs?: number;
      includeCompanies?: boolean;
    };

    const mode = body.mode === "online" ? "online" : "offline";
    const maxPages = typeof body.maxPages === "number" ? Math.floor(body.maxPages) : 1;
    const maxJobs = typeof body.maxJobs === "number" ? Math.floor(body.maxJobs) : 2;
    const includeCompanies = body.includeCompanies !== false;

    const outcome = await startCrawlRun({
      mode,
      maxPages,
      maxJobs,
      includeCompanies,
    });

    if (!outcome.ok) {
      return jsonError(outcome.code, outcome.message, outcome.status);
    }

    return jsonOk(outcome.data, outcome.mode, undefined, 202);
  } catch (err) {
    return jsonError(
      "CRAWL_START_FAILED",
      "启动采集任务失败。",
      500,
      err instanceof Error ? err.message : undefined
    );
  }
}
