import type { ApiErrorEnvelope, ApiSuccessEnvelope, DataSourceMode } from "@/lib/contracts/types";

export function jsonOk<T>(
  data: T,
  mode: DataSourceMode,
  notice?: string,
  status = 200
): Response {
  const payload: ApiSuccessEnvelope<T> = {
    data,
    meta: {
      data_mode: mode,
      generated_at: new Date().toISOString(),
      ...(notice ? { notice } : {}),
    },
  };
  return Response.json(payload, { status });
}

export function jsonError(
  code: string,
  message: string,
  status = 400,
  details?: unknown
): Response {
  const payload: ApiErrorEnvelope = {
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
  return Response.json(payload, { status });
}
