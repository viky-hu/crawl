import { jsonError, jsonOk } from "@/lib/server/api-helpers";
import { queryPipelineSamples } from "@/lib/server/data-source";

export async function GET(request: Request) {
  try {
    const filter = new URL(request.url).searchParams.get("filter") ?? undefined;
    const result = await queryPipelineSamples(filter);
    return jsonOk(result.data, result.mode, result.notice);
  } catch (err) {
    return jsonError(
      "PIPELINE_SAMPLES_FAILED",
      "读取预处理质检样本失败。",
      500,
      err instanceof Error ? err.message : undefined
    );
  }
}
