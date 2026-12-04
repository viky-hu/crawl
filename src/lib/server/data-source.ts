import fs from "node:fs";
import path from "node:path";
import type {
  CompanyDossierResponse,
  CompanyProfile,
  CrawlStatusResponse,
  DataSourceMode,
  HeadcountKind,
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
  makeExcerpt,
  queryJobsFromStore,
  queryPipelineSamplesFromStore,
  queryStatsFromStore,
  type JobQueryParams,
  type LoadedStore,
} from "@/lib/shared/in-memory-store";

export type { JobQueryParams };

function safeJsonArray(value: unknown): string[] {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function resolveSqlitePath(): string | null {
  const candidates = [
    process.env.CRAWL_SQLITE_PATH,
    path.join(process.cwd(), "nankai_data", "output", "recruitment.sqlite3"),
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function resolveRequestsLogPath(): string | null {
  const candidates = [
    path.join(process.cwd(), "nankai_probe", "evidence", "requests.jsonl"),
    path.join(process.cwd(), "data", "evidence", "requests.jsonl"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function readCumulativeBudgetUsed(): number {
  const logPath = resolveRequestsLogPath();
  if (!logPath) return 22; // Reflects documented historical probe count in demo mode
  try {
    const content = fs.readFileSync(logPath, "utf-8");
    return content.split(/\r?\n/).filter((line) => line.trim().length > 0).length;
  } catch {
    return 0;
  }
}

interface NodeSqliteStatement {
  all: () => Record<string, unknown>[];
}

interface NodeSqliteDatabase {
  prepare: (sql: string) => NodeSqliteStatement;
  close: () => void;
}

interface NodeSqliteModule {
  DatabaseSync: new (
    location: string,
    options?: { readOnly?: boolean }
  ) => NodeSqliteDatabase;
}

async function loadFromSqlite(dbPath: string): Promise<LoadedStore | null> {
  try {
    // Node 22.5+ / Node 24 ships built-in node:sqlite without native bindings
    const sqliteSpec = "node:sqlite";
    const sqliteModule = (await import(
      /* webpackIgnore: true */ sqliteSpec
    )) as NodeSqliteModule;
    const db = new sqliteModule.DatabaseSync(dbPath, { readOnly: true });
    try {
      const companyRows = db
        .prepare("SELECT * FROM companies")
        .all() as Record<string, unknown>[];
      const companies: CompanyProfile[] = companyRows.map((row) => ({
        company_id: String(row.company_id ?? ""),
        company_name: (row.company_name as string | null) ?? null,
        company_url: (row.company_url as string | null) ?? null,
        nature_raw: (row.nature_raw as string | null) ?? null,
        industry_raw: (row.industry_raw as string | null) ?? null,
        size_raw: (row.size_raw as string | null) ?? null,
        address_raw: (row.address_raw as string | null) ?? null,
        metadata_raw: (row.metadata_raw as string | null) ?? null,
        quality_flags: safeJsonArray(row.quality_flags_json),
        collected_at: (row.collected_at as string | null) ?? null,
        request_no: typeof row.request_no === "number" ? row.request_no : null,
        response_sha256: (row.response_sha256 as string | null) ?? null,
        snapshot: (row.snapshot as string | null) ?? null,
      }));
      const companyMap = new Map(companies.map((c) => [c.company_id, c]));

      const jobRows = db
        .prepare("SELECT * FROM recruitments")
        .all() as Record<string, unknown>[];
      const recruitments: RecruitmentDetail[] = jobRows.map((row) => {
        const companyId = (row.company_id as string | null) ?? null;
        const bodyRaw = (row.body_raw as string | null) ?? null;
        const descRaw = (row.description_raw as string | null) ?? null;
        const headcountKindRaw = String(row.headcount_kind ?? "missing");
        const headcountKind: HeadcountKind =
          headcountKindRaw === "number" ||
          headcountKindRaw === "unlimited" ||
          headcountKindRaw === "unparsed"
            ? headcountKindRaw
            : "missing";

        return {
          source_id: String(row.source_id ?? ""),
          title: (row.title as string | null) ?? null,
          detail_url: (row.detail_url as string | null) ?? null,
          company_id: companyId,
          company_name: (row.company_name as string | null) ?? null,
          company_url: (row.company_url as string | null) ?? null,
          locations: safeJsonArray(row.locations_json),
          locations_raw: (row.locations_raw as string | null) ?? null,
          education: safeJsonArray(row.education_json),
          education_raw: (row.education_raw as string | null) ?? null,
          job_type_raw: (row.job_type_raw as string | null) ?? null,
          major_category_raw: (row.major_category_raw as string | null) ?? null,
          headcount_raw: (row.headcount_raw as string | null) ?? null,
          headcount_value:
            typeof row.headcount_value === "number" ? row.headcount_value : null,
          headcount_kind: headcountKind,
          salary_raw: (row.salary_raw as string | null) ?? null,
          published_at_raw: (row.published_at_raw as string | null) ?? null,
          published_date: (row.published_date as string | null) ?? null,
          status_raw: (row.status_raw as string | null) ?? null,
          deadline_raw: (row.deadline_raw as string | null) ?? null,
          quality_flags: safeJsonArray(row.quality_flags_json),
          collected_at: (row.collected_at as string | null) ?? null,
          body_excerpt: makeExcerpt(bodyRaw, descRaw),
          professional_requirements_raw:
            (row.professional_requirements_raw as string | null) ?? null,
          description_raw: descRaw,
          body_raw: bodyRaw,
          responsibilities_raw: (row.responsibilities_raw as string | null) ?? null,
          requirements_raw: (row.requirements_raw as string | null) ?? null,
          benefits_raw: (row.benefits_raw as string | null) ?? null,
          request_no: typeof row.request_no === "number" ? row.request_no : null,
          response_sha256: (row.response_sha256 as string | null) ?? null,
          snapshot: (row.snapshot as string | null) ?? null,
          company_profile: companyId ? companyMap.get(companyId) ?? null : null,
        };
      });

      return {
        mode: "sqlite",
        recruitments,
        companies,
      };
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function loadDataStore(): Promise<LoadedStore> {
  const sqlitePath = resolveSqlitePath();
  if (sqlitePath) {
    const loaded = await loadFromSqlite(sqlitePath);
    if (loaded) return loaded;
  }
  return createDemoStore();
}

export async function queryJobs(params: JobQueryParams): Promise<{
  mode: DataSourceMode;
  notice?: string;
  data: JobsQueryResponse;
}> {
  const store = await loadDataStore();
  return queryJobsFromStore(store, params);
}

export async function getJobById(sourceId: string): Promise<{
  mode: DataSourceMode;
  notice?: string;
  data: RecruitmentDetail | null;
}> {
  const store = await loadDataStore();
  return getJobByIdFromStore(store, sourceId);
}

export async function getCompanyDossier(companyId: string): Promise<{
  mode: DataSourceMode;
  notice?: string;
  data: CompanyDossierResponse | null;
}> {
  const store = await loadDataStore();
  return getCompanyDossierFromStore(store, companyId);
}

export async function queryStats(filters: {
  location?: string;
  education?: string;
  jobType?: string;
  salaryRaw?: string;
}): Promise<{
  mode: DataSourceMode;
  notice?: string;
  data: StatsResponse;
}> {
  const store = await loadDataStore();
  return queryStatsFromStore(store, filters);
}

export async function queryPipelineSamples(flagFilter?: string): Promise<{
  mode: DataSourceMode;
  notice?: string;
  data: PipelineSamplesResponse;
}> {
  const store = await loadDataStore();
  return queryPipelineSamplesFromStore(store, flagFilter);
}

const crawlController = createCrawlRehearsalController(readCumulativeBudgetUsed);

export async function getCrawlStatus(): Promise<{
  mode: DataSourceMode;
  notice?: string;
  data: CrawlStatusResponse;
}> {
  const store = await loadDataStore();
  const notice = process.env.CRAWL_BACKEND_URL
    ? undefined
    : "当前未连接采集后端，任务仅在本地演练，不向源站发请求。";
  return crawlController.getCrawlStatus(store, notice);
}

export async function startCrawlRun(input: {
  mode: "online" | "offline";
  maxPages: number;
  maxJobs: number;
  includeCompanies: boolean;
}): Promise<
  | { ok: true; mode: DataSourceMode; data: CrawlStatusResponse }
  | { ok: false; status: number; code: string; message: string }
> {
  const store = await loadDataStore();
  return crawlController.startCrawlRun(store, input);
}
