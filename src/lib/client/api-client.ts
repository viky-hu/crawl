"use client";

import type {
  ApiSuccessEnvelope,
  CompanyDossierResponse,
  CrawlStatusResponse,
  DataSourceMode,
  JobsQueryResponse,
  PipelineSamplesResponse,
  RecruitmentDetail,
  StatsResponse,
} from "@/lib/contracts/types";
import {
  createCrawlRehearsalController,
  createDemoStore,
  getCompanyDossierFromStore,
  getJobByIdFromStore,
  queryJobsFromStore,
  queryPipelineSamplesFromStore,
  queryStatsFromStore,
} from "@/lib/shared/in-memory-store";

const IS_STATIC_EXPORT = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

const STATIC_NOTICE =
  "当前为静态演示站点（内置示例数据），支持本地筛选、统计与采集流程演练。";

let staticCrawlController:
  | ReturnType<typeof createCrawlRehearsalController>
  | null = null;

function getStaticStore() {
  return createDemoStore(STATIC_NOTICE);
}

function getStaticCrawlController() {
  if (!staticCrawlController) {
    staticCrawlController = createCrawlRehearsalController(() => 22);
  }
  return staticCrawlController;
}

function wrapStaticEnvelope<T>(
  data: T,
  mode: DataSourceMode,
  notice?: string
): ApiSuccessEnvelope<T> {
  return {
    data,
    meta: {
      data_mode: mode,
      generated_at: new Date().toISOString(),
      ...(notice ? { notice } : {}),
    },
  };
}

export async function fetchJobsFeed(
  queryString: string
): Promise<ApiSuccessEnvelope<JobsQueryResponse>> {
  if (IS_STATIC_EXPORT) {
    const sp = new URLSearchParams(queryString);
    const pageRaw = Number(sp.get("page") ?? "1");
    const pageSizeRaw = Number(sp.get("pageSize") ?? "20");
    const result = queryJobsFromStore(getStaticStore(), {
      q: sp.get("q") ?? undefined,
      location: sp.get("location") ?? undefined,
      education: sp.get("education") ?? undefined,
      jobType: sp.get("jobType") ?? undefined,
      salaryRaw: sp.get("salaryRaw") ?? undefined,
      companyId: sp.get("companyId") ?? undefined,
      page: Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1,
      pageSize: Number.isFinite(pageSizeRaw) && pageSizeRaw > 0 ? pageSizeRaw : 20,
    });
    return wrapStaticEnvelope(result.data, result.mode, result.notice);
  }

  const res = await fetch(`/api/jobs?${queryString}`);
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message ?? "加载招聘列表失败");
  }
  return json as ApiSuccessEnvelope<JobsQueryResponse>;
}

export async function fetchJobDetail(
  sourceId: string
): Promise<ApiSuccessEnvelope<RecruitmentDetail>> {
  if (IS_STATIC_EXPORT) {
    const result = getJobByIdFromStore(getStaticStore(), sourceId);
    if (!result.data) {
      throw new Error(`未找到源站编号为 ${sourceId} 的招聘记录。`);
    }
    return wrapStaticEnvelope(result.data, result.mode, result.notice);
  }

  const res = await fetch(`/api/jobs/${encodeURIComponent(sourceId)}`);
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message ?? "读取岗位详情失败");
  }
  return json as ApiSuccessEnvelope<RecruitmentDetail>;
}

export async function fetchStatsSlice(
  sliceQueryString: string
): Promise<ApiSuccessEnvelope<StatsResponse>> {
  if (IS_STATIC_EXPORT) {
    const sp = new URLSearchParams(sliceQueryString);
    const result = queryStatsFromStore(getStaticStore(), {
      location: sp.get("location") ?? undefined,
      education: sp.get("education") ?? undefined,
      jobType: sp.get("jobType") ?? undefined,
      salaryRaw: sp.get("salaryRaw") ?? undefined,
    });
    return wrapStaticEnvelope(result.data, result.mode, result.notice);
  }

  const res = await fetch(`/api/stats?${sliceQueryString}`);
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message ?? "统计查询失败");
  }
  return json as ApiSuccessEnvelope<StatsResponse>;
}

export async function fetchCompanyDossier(
  companyId: string
): Promise<ApiSuccessEnvelope<CompanyDossierResponse>> {
  if (IS_STATIC_EXPORT) {
    const result = getCompanyDossierFromStore(getStaticStore(), companyId);
    if (!result.data) {
      throw new Error(`未找到企业编号为 ${companyId} 的相关记录。`);
    }
    return wrapStaticEnvelope(result.data, result.mode, result.notice);
  }

  const res = await fetch(`/api/companies/${encodeURIComponent(companyId)}`);
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message ?? "读取企业档案失败");
  }
  return json as ApiSuccessEnvelope<CompanyDossierResponse>;
}

export async function fetchCrawlStatus(): Promise<
  ApiSuccessEnvelope<CrawlStatusResponse>
> {
  if (IS_STATIC_EXPORT) {
    const result = getStaticCrawlController().getCrawlStatus(
      getStaticStore(),
      "当前为静态演练模式，任务仅在浏览器本地推演，不向源站发请求。"
    );
    return wrapStaticEnvelope(result.data, result.mode, result.notice);
  }

  const res = await fetch("/api/crawl/status");
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message ?? "读取采集状态失败");
  }
  return json as ApiSuccessEnvelope<CrawlStatusResponse>;
}

export async function fetchPipelineSamples(
  filter: string
): Promise<ApiSuccessEnvelope<PipelineSamplesResponse>> {
  if (IS_STATIC_EXPORT) {
    const result = queryPipelineSamplesFromStore(
      getStaticStore(),
      filter === "all" ? undefined : filter
    );
    return wrapStaticEnvelope(result.data, result.mode, result.notice);
  }

  const qs = filter === "all" ? "" : `?filter=${encodeURIComponent(filter)}`;
  const res = await fetch(`/api/pipeline/samples${qs}`);
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message ?? "读取预处理质检样本失败");
  }
  return json as ApiSuccessEnvelope<PipelineSamplesResponse>;
}

export async function triggerCrawlRun(body: {
  mode: "online" | "offline";
  maxPages: number;
  maxJobs: number;
  includeCompanies: boolean;
}): Promise<{ ok: true; data: CrawlStatusResponse } | { ok: false; message: string }> {
  if (IS_STATIC_EXPORT) {
    const outcome = getStaticCrawlController().startCrawlRun(getStaticStore(), body);
    if (!outcome.ok) {
      return { ok: false, message: outcome.message };
    }
    return { ok: true, data: outcome.data };
  }

  const res = await fetch("/api/crawl/runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) {
    return { ok: false, message: json?.error?.message ?? "无法启动任务" };
  }
  return { ok: true, data: json.data as CrawlStatusResponse };
}
