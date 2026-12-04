export type HeadcountKind = "number" | "unlimited" | "unparsed" | "missing";

export type DataSourceMode = "sqlite" | "backend_proxy" | "demo_fixture";

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ApiSuccessEnvelope<T> {
  data: T;
  meta: {
    data_mode: DataSourceMode;
    generated_at: string;
    notice?: string;
  };
}

export interface CompanyProfile {
  company_id: string;
  company_name: string | null;
  company_url: string | null;
  nature_raw: string | null;
  industry_raw: string | null;
  size_raw: string | null;
  address_raw: string | null;
  metadata_raw: string | null;
  quality_flags: string[];
  collected_at: string | null;
  request_no: number | null;
  response_sha256: string | null;
  snapshot: string | null;
}

export interface RecruitmentListItem {
  source_id: string;
  title: string | null;
  detail_url: string | null;
  company_id: string | null;
  company_name: string | null;
  company_url: string | null;
  locations: string[];
  locations_raw: string | null;
  education: string[];
  education_raw: string | null;
  job_type_raw: string | null;
  major_category_raw: string | null;
  headcount_raw: string | null;
  headcount_value: number | null;
  headcount_kind: HeadcountKind;
  salary_raw: string | null;
  published_at_raw: string | null;
  published_date: string | null;
  status_raw: string | null;
  deadline_raw: string | null;
  quality_flags: string[];
  collected_at: string | null;
  body_excerpt: string | null;
  match_source?: "title_or_company" | "body" | null;
}

export interface RecruitmentDetail extends RecruitmentListItem {
  professional_requirements_raw: string | null;
  description_raw: string | null;
  body_raw: string | null;
  responsibilities_raw: string | null;
  requirements_raw: string | null;
  benefits_raw: string | null;
  request_no: number | null;
  response_sha256: string | null;
  snapshot: string | null;
  company_profile: CompanyProfile | null;
}

export interface JobsFacets {
  locations: string[];
  educations: string[];
  jobTypes: string[];
  salaries: string[];
}

export interface JobsQueryResponse {
  items: RecruitmentListItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  latest_collected_at: string | null;
  facets: JobsFacets;
}

export interface CompanyDossierResponse {
  company_id: string;
  company_name: string | null;
  company_url: string | null;
  profile_available: boolean;
  profile: CompanyProfile | null;
  jobs: RecruitmentListItem[];
}

export interface DistributionBucket {
  label: string;
  count: number;
  is_missing?: boolean;
  filter_value?: string;
}

export interface TopCompanyBucket {
  company_id: string | null;
  company_name: string;
  job_count: number;
  profile_available: boolean;
  nature_raw: string | null;
  industry_raw: string | null;
  is_unlinked?: boolean;
}

export interface MonthlyBucket {
  month: string;
  count: number;
}

export interface StatsResponse {
  scope: {
    total_recruitments: number;
    filtered_recruitments: number;
    distinct_companies: number;
    companies_with_profile: number;
    companies_without_profile: number;
    recruitments_without_company_profile: number;
    latest_collected_at: string | null;
    earliest_published_date: string | null;
    latest_published_date: string | null;
    active_filters: {
      location?: string;
      education?: string;
      jobType?: string;
      salaryRaw?: string;
    };
  };
  salary_distribution: DistributionBucket[];
  job_type_distribution: DistributionBucket[];
  location_distribution: DistributionBucket[];
  education_distribution: DistributionBucket[];
  monthly_published: MonthlyBucket[];
  top_companies: TopCompanyBucket[];
  company_nature_distribution: DistributionBucket[];
  company_industry_distribution: DistributionBucket[];
  company_size_distribution: DistributionBucket[];
}

export type CrawlRunState =
  | "idle"
  | "running"
  | "completed_bounded_sample"
  | "completed_offline_replay"
  | "stopped"
  | "failed";

export interface CrawlStatusResponse {
  run_id: string | null;
  state: CrawlRunState;
  mode: "online" | "offline" | null;
  budget: {
    used: number;
    limit: number;
    remaining: number;
  };
  rules: {
    min_interval_seconds: number;
    serial_only: boolean;
    stop_on_http_codes: number[];
  };
  active_step: number;
  progress: {
    list_pages: number;
    unique_list_records: number;
    jobs_fetched: number;
    companies_fetched: number;
    duplicate_ids: number;
  };
  result: {
    started_at: string | null;
    ended_at: string | null;
    added_jobs: number;
    updated_jobs: number;
    unchanged_jobs: number;
    added_companies: number;
    updated_companies: number;
    stop_reason: string | null;
  } | null;
  last_attempt_at: string | null;
  last_success_at: string | null;
  logs: string[];
}

export interface PipelineSampleItem {
  source_id: string;
  title: string | null;
  company_name: string | null;
  quality_flags: string[];
  has_company_profile: boolean;
  company_address_flag: boolean;
  raw_preview: {
    title: string | null;
    locations_raw: string | null;
    education_raw: string | null;
    headcount_raw: string | null;
    published_at_raw: string | null;
    salary_raw: string | null;
    company_address_raw: string | null;
  };
  normalized_preview: {
    locations: string[];
    education: string[];
    headcount_value: number | null;
    headcount_kind: HeadcountKind;
    published_date: string | null;
    quality_flags: string[];
    company_quality_flags: string[];
  };
  provenance: {
    collected_at: string | null;
    request_no: number | null;
    response_sha256: string | null;
    snapshot: string | null;
  };
}

export interface PipelineSamplesResponse {
  total_in_db: number;
  flagged_count: number;
  missing_company_profile_count: number;
  items: PipelineSampleItem[];
}
