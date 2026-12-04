import type {
  CompanyDossierResponse,
  CompanyProfile,
  CrawlStatusResponse,
  DataSourceMode,
  DistributionBucket,
  JobsQueryResponse,
  MonthlyBucket,
  PipelineSampleItem,
  PipelineSamplesResponse,
  RecruitmentDetail,
  RecruitmentListItem,
  StatsResponse,
  TopCompanyBucket,
} from "@/lib/contracts/types";
import { DEMO_COMPANIES, DEMO_RECRUITMENTS } from "@/lib/server/demo-fixtures";

export interface LoadedStore {
  mode: DataSourceMode;
  notice?: string;
  recruitments: RecruitmentDetail[];
  companies: CompanyProfile[];
}

export interface JobQueryParams {
  q?: string;
  location?: string;
  education?: string;
  jobType?: string;
  salaryRaw?: string;
  companyId?: string;
  page?: number;
  pageSize?: number;
}

export function createDemoStore(
  notice = "当前为本地示例数据，生成 recruitment.sqlite3 后自动切换。"
): LoadedStore {
  return {
    mode: "demo_fixture",
    notice,
    recruitments: DEMO_RECRUITMENTS,
    companies: DEMO_COMPANIES,
  };
}

export function makeExcerpt(
  bodyRaw: string | null | undefined,
  descriptionRaw: string | null | undefined
): string | null {
  const source = (descriptionRaw || bodyRaw || "").replace(/\s+/g, " ").trim();
  if (!source) return null;
  return source.length > 130 ? `${source.slice(0, 130)}…` : source;
}

export function toListItem(
  detail: RecruitmentDetail,
  matchSource: "title_or_company" | "body" | null = null
): RecruitmentListItem {
  return {
    source_id: detail.source_id,
    title: detail.title,
    detail_url: detail.detail_url,
    company_id: detail.company_id,
    company_name: detail.company_name,
    company_url: detail.company_url,
    locations: detail.locations,
    locations_raw: detail.locations_raw,
    education: detail.education,
    education_raw: detail.education_raw,
    job_type_raw: detail.job_type_raw,
    major_category_raw: detail.major_category_raw,
    headcount_raw: detail.headcount_raw,
    headcount_value: detail.headcount_value,
    headcount_kind: detail.headcount_kind,
    salary_raw: detail.salary_raw,
    published_at_raw: detail.published_at_raw,
    published_date: detail.published_date,
    status_raw: detail.status_raw,
    deadline_raw: detail.deadline_raw,
    quality_flags: detail.quality_flags,
    collected_at: detail.collected_at,
    body_excerpt: detail.body_excerpt,
    match_source: matchSource,
  };
}

export function compareDefaultOrder(
  a: RecruitmentDetail,
  b: RecruitmentDetail
): number {
  const dateA = a.published_date ?? "";
  const dateB = b.published_date ?? "";
  if (dateA !== dateB) return dateB.localeCompare(dateA);
  // Stable same-day tie-breaker by numeric source_id descending
  const numA = Number(a.source_id);
  const numB = Number(b.source_id);
  if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
    return numB - numA;
  }
  return b.source_id.localeCompare(a.source_id);
}

export function normalizeSalaryKey(salaryRaw: string | null): string {
  const cleaned = salaryRaw?.replace(/\s+/g, " ").trim();
  return cleaned || "__MISSING__";
}

export function buildSortedBuckets(
  counts: Map<string, number>,
  missingLabel: string,
  missingCount: number
): DistributionBucket[] {
  const list: DistributionBucket[] = Array.from(counts.entries())
    .map(([label, count]) => ({
      label,
      count,
      filter_value: label,
      is_missing: false,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "zh-CN"));

  if (missingCount > 0) {
    list.push({
      label: missingLabel,
      count: missingCount,
      filter_value: "__MISSING__",
      is_missing: true,
    });
  }
  return list;
}

export function queryJobsFromStore(
  store: LoadedStore,
  params: JobQueryParams
): {
  mode: DataSourceMode;
  notice?: string;
  data: JobsQueryResponse;
} {
  const q = params.q?.trim().toLowerCase() || "";
  const location = params.location?.trim() || "";
  const education = params.education?.trim() || "";
  const jobType = params.jobType?.trim() || "";
  const salaryRaw = params.salaryRaw?.trim() || "";
  const companyId = params.companyId?.trim() || "";
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 20));

  // Build facets from the full dataset so users can always switch cleanly
  const locationSet = new Set<string>();
  const educationSet = new Set<string>();
  const jobTypeSet = new Set<string>();
  const salarySet = new Set<string>();
  let latestCollected: string | null = null;

  for (const job of store.recruitments) {
    for (const loc of job.locations) locationSet.add(loc);
    for (const edu of job.education) educationSet.add(edu);
    if (job.job_type_raw) jobTypeSet.add(job.job_type_raw);
    const cleanedSalary = job.salary_raw?.replace(/\s+/g, " ").trim();
    if (cleanedSalary) salarySet.add(cleanedSalary);
    if (job.collected_at && (!latestCollected || job.collected_at > latestCollected)) {
      latestCollected = job.collected_at;
    }
  }

  const matched: {
    job: RecruitmentDetail;
    rank: number;
    matchSource: "title_or_company" | "body" | null;
  }[] = [];

  for (const job of store.recruitments) {
    if (location) {
      if (location === "__MISSING__") {
        if (job.locations.length > 0) continue;
      } else if (!job.locations.includes(location)) {
        continue;
      }
    }
    if (education) {
      if (education === "__MISSING__") {
        if (job.education.length > 0) continue;
      } else if (!job.education.includes(education)) {
        continue;
      }
    }
    if (jobType) {
      if (jobType === "__MISSING__") {
        if (job.job_type_raw) continue;
      } else if (job.job_type_raw !== jobType) {
        continue;
      }
    }
    if (salaryRaw) {
      if (normalizeSalaryKey(job.salary_raw) !== salaryRaw) {
        continue;
      }
    }
    if (companyId) {
      if (companyId === "__UNLINKED__") {
        if (job.company_id) continue;
      } else if (job.company_id !== companyId) {
        continue;
      }
    }

    if (q) {
      const titleHit = (job.title ?? "").toLowerCase().includes(q);
      const companyHit = (job.company_name ?? "").toLowerCase().includes(q);
      const bodyHit = (job.body_raw ?? "").toLowerCase().includes(q);
      if (!titleHit && !companyHit && !bodyHit) continue;
      matched.push({
        job,
        rank: titleHit || companyHit ? 0 : 1,
        matchSource: titleHit || companyHit ? "title_or_company" : "body",
      });
    } else {
      matched.push({ job, rank: 0, matchSource: null });
    }
  }

  matched.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return compareDefaultOrder(a.job, b.job);
  });

  const total = matched.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const pageItems = matched
    .slice(start, start + pageSize)
    .map((entry) => toListItem(entry.job, entry.matchSource));

  return {
    mode: store.mode,
    notice: store.notice,
    data: {
      items: pageItems,
      total,
      page: safePage,
      page_size: pageSize,
      total_pages: totalPages,
      latest_collected_at: latestCollected,
      facets: {
        locations: Array.from(locationSet).sort((a, b) => a.localeCompare(b, "zh-CN")),
        educations: Array.from(educationSet),
        jobTypes: Array.from(jobTypeSet).sort((a, b) => a.localeCompare(b, "zh-CN")),
        salaries: Array.from(salarySet),
      },
    },
  };
}

export function getJobByIdFromStore(
  store: LoadedStore,
  sourceId: string
): {
  mode: DataSourceMode;
  notice?: string;
  data: RecruitmentDetail | null;
} {
  const found = store.recruitments.find((j) => j.source_id === sourceId) ?? null;
  return {
    mode: store.mode,
    notice: store.notice,
    data: found,
  };
}

export function getCompanyDossierFromStore(
  store: LoadedStore,
  companyId: string
): {
  mode: DataSourceMode;
  notice?: string;
  data: CompanyDossierResponse | null;
} {
  const profile = store.companies.find((c) => c.company_id === companyId) ?? null;
  const jobs = store.recruitments
    .filter((j) => j.company_id === companyId)
    .sort(compareDefaultOrder);

  if (!profile && jobs.length === 0) {
    return { mode: store.mode, notice: store.notice, data: null };
  }

  return {
    mode: store.mode,
    notice: store.notice,
    data: {
      company_id: companyId,
      company_name: profile?.company_name ?? jobs[0]?.company_name ?? null,
      company_url: profile?.company_url ?? jobs[0]?.company_url ?? null,
      profile_available: Boolean(profile),
      profile,
      jobs: jobs.map((j) => toListItem(j)),
    },
  };
}

export function queryStatsFromStore(
  store: LoadedStore,
  filters: {
    location?: string;
    education?: string;
    jobType?: string;
    salaryRaw?: string;
  }
): {
  mode: DataSourceMode;
  notice?: string;
  data: StatsResponse;
} {
  const allJobs = store.recruitments;
  const companyMap = new Map(store.companies.map((c) => [c.company_id, c]));

  const filteredJobs = allJobs.filter((job) => {
    if (filters.location) {
      if (filters.location === "__MISSING__") {
        if (job.locations.length > 0) return false;
      } else if (!job.locations.includes(filters.location)) {
        return false;
      }
    }
    if (filters.education) {
      if (filters.education === "__MISSING__") {
        if (job.education.length > 0) return false;
      } else if (!job.education.includes(filters.education)) {
        return false;
      }
    }
    if (filters.jobType) {
      if (filters.jobType === "__MISSING__") {
        if (job.job_type_raw) return false;
      } else if (job.job_type_raw !== filters.jobType) {
        return false;
      }
    }
    if (filters.salaryRaw) {
      if (normalizeSalaryKey(job.salary_raw) !== filters.salaryRaw) {
        return false;
      }
    }
    return true;
  });

  const salaryCounts = new Map<string, number>();
  let salaryMissing = 0;
  const jobTypeCounts = new Map<string, number>();
  let jobTypeMissing = 0;
  const locationCounts = new Map<string, number>();
  let locationMissing = 0;
  const educationCounts = new Map<string, number>();
  let educationMissing = 0;
  const monthlyCounts = new Map<string, number>();

  const companyJobCounts = new Map<
    string,
    { company_id: string | null; company_name: string; count: number; is_unlinked?: boolean }
  >();
  const distinctCompanyIds = new Set<string>();
  let jobsWithoutCompanyProfile = 0;

  let latestCollected: string | null = null;
  let earliestPublished: string | null = null;
  let latestPublished: string | null = null;

  for (const job of filteredJobs) {
    const salaryClean = job.salary_raw?.replace(/\s+/g, " ").trim();
    if (salaryClean) {
      salaryCounts.set(salaryClean, (salaryCounts.get(salaryClean) ?? 0) + 1);
    } else {
      salaryMissing += 1;
    }

    if (job.job_type_raw) {
      jobTypeCounts.set(job.job_type_raw, (jobTypeCounts.get(job.job_type_raw) ?? 0) + 1);
    } else {
      jobTypeMissing += 1;
    }

    if (job.locations.length === 0) {
      locationMissing += 1;
    } else {
      for (const loc of new Set(job.locations)) {
        locationCounts.set(loc, (locationCounts.get(loc) ?? 0) + 1);
      }
    }

    if (job.education.length === 0) {
      educationMissing += 1;
    } else {
      for (const edu of new Set(job.education)) {
        educationCounts.set(edu, (educationCounts.get(edu) ?? 0) + 1);
      }
    }

    if (job.published_date) {
      const month = job.published_date.slice(0, 7);
      monthlyCounts.set(month, (monthlyCounts.get(month) ?? 0) + 1);
      if (!earliestPublished || job.published_date < earliestPublished) {
        earliestPublished = job.published_date;
      }
      if (!latestPublished || job.published_date > latestPublished) {
        latestPublished = job.published_date;
      }
    }

    if (job.collected_at && (!latestCollected || job.collected_at > latestCollected)) {
      latestCollected = job.collected_at;
    }

    if (job.company_id) {
      distinctCompanyIds.add(job.company_id);
      if (!companyMap.has(job.company_id)) {
        jobsWithoutCompanyProfile += 1;
      }
      const prev = companyJobCounts.get(job.company_id);
      if (prev) {
        prev.count += 1;
      } else {
        companyJobCounts.set(job.company_id, {
          company_id: job.company_id,
          company_name:
            companyMap.get(job.company_id)?.company_name ??
            job.company_name ??
            `企业 #${job.company_id}`,
          count: 1,
        });
      }
    } else {
      jobsWithoutCompanyProfile += 1;
      const prev = companyJobCounts.get("__UNLINKED__");
      if (prev) {
        prev.count += 1;
      } else {
        companyJobCounts.set("__UNLINKED__", {
          company_id: null,
          company_name: "未关联企业",
          count: 1,
          is_unlinked: true,
        });
      }
    }
  }

  const topCompanies: TopCompanyBucket[] = Array.from(companyJobCounts.values())
    .sort((a, b) => b.count - a.count || a.company_name.localeCompare(b.company_name, "zh-CN"))
    .slice(0, 10)
    .map((item) => {
      const profile = item.company_id ? companyMap.get(item.company_id) ?? null : null;
      return {
        company_id: item.company_id,
        company_name: item.company_name,
        job_count: item.count,
        profile_available: Boolean(profile),
        nature_raw: profile?.nature_raw ?? null,
        industry_raw: profile?.industry_raw ?? null,
        is_unlinked: item.is_unlinked,
      };
    });

  const scopedProfiles: CompanyProfile[] = [];
  let scopedCompaniesWithoutProfile = 0;
  for (const cid of distinctCompanyIds) {
    const profile = companyMap.get(cid);
    if (profile) scopedProfiles.push(profile);
    else scopedCompaniesWithoutProfile += 1;
  }

  const natureCounts = new Map<string, number>();
  let natureMissing = 0;
  const industryCounts = new Map<string, number>();
  let industryMissing = 0;
  const sizeCounts = new Map<string, number>();
  let sizeMissing = 0;

  for (const profile of scopedProfiles) {
    if (profile.nature_raw) {
      natureCounts.set(profile.nature_raw, (natureCounts.get(profile.nature_raw) ?? 0) + 1);
    } else {
      natureMissing += 1;
    }
    if (profile.industry_raw) {
      industryCounts.set(profile.industry_raw, (industryCounts.get(profile.industry_raw) ?? 0) + 1);
    } else {
      industryMissing += 1;
    }
    if (profile.size_raw) {
      sizeCounts.set(profile.size_raw, (sizeCounts.get(profile.size_raw) ?? 0) + 1);
    } else {
      sizeMissing += 1;
    }
  }

  const monthlyPublished: MonthlyBucket[] = Array.from(monthlyCounts.entries())
    .map(([month, count]) => ({ month, count }))
    .sort((a, b) => a.month.localeCompare(b.month));

  return {
    mode: store.mode,
    notice: store.notice,
    data: {
      scope: {
        total_recruitments: allJobs.length,
        filtered_recruitments: filteredJobs.length,
        distinct_companies: distinctCompanyIds.size,
        companies_with_profile: scopedProfiles.length,
        companies_without_profile: scopedCompaniesWithoutProfile,
        recruitments_without_company_profile: jobsWithoutCompanyProfile,
        latest_collected_at: latestCollected,
        earliest_published_date: earliestPublished,
        latest_published_date: latestPublished,
        active_filters: filters,
      },
      salary_distribution: buildSortedBuckets(salaryCounts, "未提取到薪资", salaryMissing),
      job_type_distribution: buildSortedBuckets(jobTypeCounts, "未标示职位类别", jobTypeMissing),
      location_distribution: buildSortedBuckets(locationCounts, "未提取到地区", locationMissing),
      education_distribution: buildSortedBuckets(educationCounts, "未提取到学历", educationMissing),
      monthly_published: monthlyPublished,
      top_companies: topCompanies,
      company_nature_distribution: buildSortedBuckets(natureCounts, "企业资料未提供性质", natureMissing),
      company_industry_distribution: buildSortedBuckets(industryCounts, "企业资料未提供行业", industryMissing),
      company_size_distribution: buildSortedBuckets(sizeCounts, "企业资料未提供规模", sizeMissing),
    },
  };
}

export function queryPipelineSamplesFromStore(
  store: LoadedStore,
  flagFilter?: string
): {
  mode: DataSourceMode;
  notice?: string;
  data: PipelineSamplesResponse;
} {
  const allItems: PipelineSampleItem[] = store.recruitments.map((job) => {
    const companyFlags = job.company_profile?.quality_flags ?? [];
    return {
      source_id: job.source_id,
      title: job.title,
      company_name: job.company_name,
      quality_flags: job.quality_flags,
      has_company_profile: Boolean(job.company_profile),
      company_address_flag: companyFlags.includes("address_looks_like_url"),
      raw_preview: {
        title: job.title,
        locations_raw: job.locations_raw,
        education_raw: job.education_raw,
        headcount_raw: job.headcount_raw,
        published_at_raw: job.published_at_raw,
        salary_raw: job.salary_raw,
        company_address_raw: job.company_profile?.address_raw ?? null,
      },
      normalized_preview: {
        locations: job.locations,
        education: job.education,
        headcount_value: job.headcount_value,
        headcount_kind: job.headcount_kind,
        published_date: job.published_date,
        quality_flags: job.quality_flags,
        company_quality_flags: companyFlags,
      },
      provenance: {
        collected_at: job.collected_at,
        request_no: job.request_no,
        response_sha256: job.response_sha256,
        snapshot: job.snapshot,
      },
    };
  });

  const flaggedCount = allItems.filter(
    (item) => item.quality_flags.length > 0 || item.company_address_flag
  ).length;
  const missingCompanyCount = allItems.filter((item) => !item.has_company_profile).length;

  let filtered = allItems;
  if (flagFilter === "flagged") {
    filtered = allItems.filter(
      (item) => item.quality_flags.length > 0 || item.company_address_flag
    );
  } else if (flagFilter === "missing_company") {
    filtered = allItems.filter((item) => !item.has_company_profile);
  } else if (flagFilter === "clean") {
    filtered = allItems.filter(
      (item) =>
        item.quality_flags.length === 0 &&
        !item.company_address_flag &&
        item.has_company_profile
    );
  }

  return {
    mode: store.mode,
    notice: store.notice,
    data: {
      total_in_db: allItems.length,
      flagged_count: flaggedCount,
      missing_company_profile_count: missingCompanyCount,
      items: filtered,
    },
  };
}

interface InternalCrawlState {
  running: boolean;
  runId: string | null;
  mode: "online" | "offline" | null;
  startedAtMs: number;
  maxPages: number;
  maxJobs: number;
  includeCompanies: boolean;
  state: CrawlStatusResponse["state"];
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  result: CrawlStatusResponse["result"];
  logs: string[];
}

export function createCrawlRehearsalController(getBudgetUsed: () => number) {
  const crawlState: InternalCrawlState = {
    running: false,
    runId: null,
    mode: null,
    startedAtMs: 0,
    maxPages: 1,
    maxJobs: 2,
    includeCompanies: true,
    state: "idle",
    lastAttemptAt: "2026-12-03T10:12:51+08:00",
    lastSuccessAt: "2026-12-03T10:12:51+08:00",
    result: {
      started_at: "2026-12-03T10:12:10+08:00",
      ended_at: "2026-12-03T10:12:51+08:00",
      added_jobs: 3,
      updated_jobs: 1,
      unchanged_jobs: 6,
      added_companies: 2,
      updated_companies: 0,
      stop_reason: "达到本次列表页数与详情上限（有界采样完成）",
    },
    logs: [
      "[10:12:10] 初始化 HttpClient：读取累计预算 22/45，串行间隔 ≥ 3.1s",
      "[10:12:14] Step 01 · robots 核验完成（已确认 robots 404 有界试采例外）",
      "[10:12:20] Step 02 · 获取列表页 1 页，解析去重职位 10 条（跨页重复 0）",
      "[10:12:38] Step 03 · 拉取详情页 4 条，保留技能与福利原文",
      "[10:12:48] Step 04 · 按企业 ID 去重拉取企业资料 2 家",
      "[10:12:51] Step 05 · nankai_data 清洗并事务入库：新增 3、更新 1、无变化 6",
    ],
  };

  function computeLiveCrawlSnapshot(): CrawlStatusResponse {
    const used = getBudgetUsed();
    const limit = 45;

    if (!crawlState.running) {
      return {
        run_id: crawlState.runId,
        state: crawlState.state,
        mode: crawlState.mode,
        budget: { used, limit, remaining: Math.max(0, limit - used) },
        rules: {
          min_interval_seconds: 3.1,
          serial_only: true,
          stop_on_http_codes: [403, 429],
        },
        active_step: crawlState.state === "idle" ? 0 : 5,
        progress: {
          list_pages: crawlState.maxPages,
          unique_list_records: crawlState.maxJobs * 2,
          jobs_fetched: crawlState.maxJobs,
          companies_fetched: crawlState.includeCompanies ? Math.min(2, crawlState.maxJobs) : 0,
          duplicate_ids: 0,
        },
        result: crawlState.result,
        last_attempt_at: crawlState.lastAttemptAt,
        last_success_at: crawlState.lastSuccessAt,
        logs: crawlState.logs,
      };
    }

    const elapsedSec = (Date.now() - crawlState.startedAtMs) / 1000;
    const isOffline = crawlState.mode === "offline";
    const stepDur = isOffline ? 1.1 : 1.6;
    const activeStep = Math.min(5, Math.floor(elapsedSec / stepDur) + 1);

    const liveLogs: string[] = [
      `[${crawlState.lastAttemptAt?.slice(11, 19) ?? "NOW"}] 启动${
        isOffline ? "离线快照回放演练（0 网络请求）" : "前端模拟有界采集（未连接 Python 后端，不发真实外网请求）"
      } · 参数 max_pages=${crawlState.maxPages}, max_jobs=${crawlState.maxJobs}`,
    ];
    if (activeStep >= 1) {
      liveLogs.push(
        isOffline
          ? "Step 01 · 跳过网络 robots 检查，校验本地快照目录与 requests.jsonl 索引"
          : "Step 01 · 检查目标站 robots 规则与累计预算水位"
      );
    }
    if (activeStep >= 2) {
      liveLogs.push(
        `Step 02 · 解析列表页 ${crawlState.maxPages} 页，按 source_id 去重`
      );
    }
    if (activeStep >= 3) {
      liveLogs.push(
        `Step 03 · 提取目标正文 zpnr（排除底部推荐岗位），保留薪资与福利原文`
      );
    }
    if (activeStep >= 4) {
      liveLogs.push(
        crawlState.includeCompanies
          ? "Step 04 · 按 company_id 去重提取企业性质、行业、规模与地址原文"
          : "Step 04 · 按本次参数跳过企业详情请求"
      );
    }

    if (elapsedSec >= stepDur * 5) {
      const endedAt = new Date().toISOString();
      crawlState.running = false;
      crawlState.state = isOffline ? "completed_offline_replay" : "completed_bounded_sample";
      crawlState.lastSuccessAt = endedAt;
      crawlState.result = {
        started_at: crawlState.lastAttemptAt,
        ended_at: endedAt,
        added_jobs: 0,
        updated_jobs: 0,
        unchanged_jobs: crawlState.maxJobs,
        added_companies: 0,
        updated_companies: 0,
        stop_reason: isOffline
          ? "离线快照回放演练完成（相同内容不计作更新，网络请求 0）"
          : "前端演示运行结束（接入 Python 采集服务后将执行真实有界采集并比对入库）",
      };
      liveLogs.push(
        `Step 05 · 入库比对完成：新增 0、更新 0、内容一致未重复计更新 ${crawlState.maxJobs} 条`
      );
      crawlState.logs = liveLogs;
      return computeLiveCrawlSnapshot();
    }

    return {
      run_id: crawlState.runId,
      state: "running",
      mode: crawlState.mode,
      budget: { used, limit, remaining: Math.max(0, limit - used) },
      rules: {
        min_interval_seconds: 3.1,
        serial_only: true,
        stop_on_http_codes: [403, 429],
      },
      active_step: activeStep,
      progress: {
        list_pages: activeStep >= 2 ? crawlState.maxPages : 0,
        unique_list_records: activeStep >= 2 ? crawlState.maxJobs * 2 : 0,
        jobs_fetched: activeStep >= 3 ? Math.min(crawlState.maxJobs, activeStep - 1) : 0,
        companies_fetched:
          activeStep >= 4 && crawlState.includeCompanies ? 1 : 0,
        duplicate_ids: 0,
      },
      result: null,
      last_attempt_at: crawlState.lastAttemptAt,
      last_success_at: crawlState.lastSuccessAt,
      logs: liveLogs,
    };
  }

  function getCrawlStatus(
    store: LoadedStore,
    notice?: string
  ): {
    mode: DataSourceMode;
    notice?: string;
    data: CrawlStatusResponse;
  } {
    return {
      mode: store.mode,
      notice,
      data: computeLiveCrawlSnapshot(),
    };
  }

  function startCrawlRun(
    store: LoadedStore,
    input: {
      mode: "online" | "offline";
      maxPages: number;
      maxJobs: number;
      includeCompanies: boolean;
    }
  ):
    | { ok: true; mode: DataSourceMode; data: CrawlStatusResponse }
    | { ok: false; status: number; code: string; message: string } {
    computeLiveCrawlSnapshot();

    if (crawlState.running) {
      return {
        ok: false,
        status: 409,
        code: "CRAWL_ALREADY_RUNNING",
        message: "已有采集或回放任务正在运行，同一时刻仅允许执行一个串行任务。",
      };
    }

    if (
      input.maxPages < 1 ||
      input.maxPages > 5 ||
      input.maxJobs < 1 ||
      input.maxJobs > 15
    ) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_BOUNDS",
        message: "为遵守有界采集规范，单次列表页数限制为 1–5 页，详情条数限制为 1–15 条。",
      };
    }

    const nowIso = new Date().toISOString();
    crawlState.running = true;
    crawlState.runId = `run_${Date.now()}`;
    crawlState.mode = input.mode;
    crawlState.startedAtMs = Date.now();
    crawlState.maxPages = input.maxPages;
    crawlState.maxJobs = input.maxJobs;
    crawlState.includeCompanies = input.includeCompanies;
    crawlState.state = "running";
    crawlState.lastAttemptAt = nowIso;
    crawlState.result = null;

    return {
      ok: true,
      mode: store.mode,
      data: computeLiveCrawlSnapshot(),
    };
  }

  return { getCrawlStatus, startCrawlRun };
}
