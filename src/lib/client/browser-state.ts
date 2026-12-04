"use client";

import { useSyncExternalStore } from "react";
import type { RecruitmentListItem } from "@/lib/contracts/types";

export type ShortlistStage = "considering" | "applied" | "interview" | "archived";

export interface ShortlistEntry {
  source_id: string;
  title: string;
  company_name: string;
  company_id: string | null;
  salary_raw: string | null;
  locations: string[];
  education: string[];
  job_type_raw: string | null;
  published_date: string | null;
  deadline_raw: string | null;
  detail_url: string | null;
  stage: ShortlistStage;
  note: string;
  saved_at: string;
}

export interface HistoryEntry {
  source_id: string;
  title: string;
  company_name: string;
  salary_raw: string | null;
  published_date: string | null;
  viewed_at: string;
}

export interface PushProfile {
  locations: string[];
  educations: string[];
  jobTypes: string[];
  keywords: string[];
}

export interface BrowserState {
  version: 1;
  profile: PushProfile;
  shortlist: ShortlistEntry[];
  readIds: string[];
  history: HistoryEntry[];
  lastVisitAt: string | null;
}

const STORAGE_KEY = "crawl.student.state.v1";

const EMPTY_STATE: BrowserState = {
  version: 1,
  profile: {
    locations: [],
    educations: [],
    jobTypes: [],
    keywords: [],
  },
  shortlist: [],
  readIds: [],
  history: [],
  lastVisitAt: null,
};

let memoryState: BrowserState = EMPTY_STATE;
let hydrated = false;
let storageCorrupted = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function normalizeState(raw: unknown): BrowserState | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<BrowserState>;
  const profile = obj.profile;
  return {
    version: 1,
    profile: {
      locations: Array.isArray(profile?.locations)
        ? profile.locations.filter((v): v is string => typeof v === "string")
        : [],
      educations: Array.isArray(profile?.educations)
        ? profile.educations.filter((v): v is string => typeof v === "string")
        : [],
      jobTypes: Array.isArray(profile?.jobTypes)
        ? profile.jobTypes.filter((v): v is string => typeof v === "string")
        : [],
      keywords: Array.isArray(profile?.keywords)
        ? profile.keywords.filter((v): v is string => typeof v === "string")
        : [],
    },
    shortlist: Array.isArray(obj.shortlist) ? obj.shortlist.slice(0, 500) : [],
    readIds: Array.isArray(obj.readIds)
      ? obj.readIds.filter((v): v is string => typeof v === "string").slice(0, 3000)
      : [],
    history: Array.isArray(obj.history) ? obj.history.slice(0, 50) : [],
    lastVisitAt: typeof obj.lastVisitAt === "string" ? obj.lastVisitAt : null,
  };
}

function ensureHydrated() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      memoryState = EMPTY_STATE;
      return;
    }
    const parsed = normalizeState(JSON.parse(raw));
    if (parsed) {
      memoryState = parsed;
    } else {
      storageCorrupted = true;
    }
  } catch {
    storageCorrupted = true;
  }
}

function persist(next: BrowserState) {
  memoryState = next;
  if (typeof window !== "undefined" && !storageCorrupted) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Fall back silently to memory store if quota exceeded
    }
  }
  notify();
}

function subscribe(callback: () => void) {
  ensureHydrated();
  listeners.add(callback);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const parsed = normalizeState(JSON.parse(event.newValue));
      if (parsed) {
        memoryState = parsed;
        notify();
      }
    } catch {
      // Ignore malformed cross-tab payload
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }

  return () => {
    listeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getSnapshot(): BrowserState {
  ensureHydrated();
  return memoryState;
}

function getServerSnapshot(): BrowserState {
  return EMPTY_STATE;
}

export function useBrowserState(): BrowserState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function isPushProfileConfigured(profile: PushProfile): boolean {
  return (
    profile.locations.length > 0 ||
    profile.educations.length > 0 ||
    profile.jobTypes.length > 0 ||
    profile.keywords.length > 0
  );
}

export function evaluateProfileMatches(
  job: RecruitmentListItem,
  profile: PushProfile
): string[] {
  const reasons: string[] = [];
  if (profile.locations.length > 0) {
    const hitLoc = job.locations.filter((loc) =>
      profile.locations.some((pref) => loc.includes(pref) || pref.includes(loc))
    );
    if (hitLoc.length > 0) reasons.push(`地区：${hitLoc[0]}`);
  }
  if (profile.educations.length > 0) {
    const hitEdu = job.education.filter((edu) => profile.educations.includes(edu));
    if (hitEdu.length > 0) reasons.push(`学历：${hitEdu[0]}`);
  }
  if (profile.jobTypes.length > 0 && job.job_type_raw) {
    if (profile.jobTypes.includes(job.job_type_raw)) {
      reasons.push(`类别：${job.job_type_raw}`);
    }
  }
  if (profile.keywords.length > 0) {
    const haystack = `${job.title ?? ""} ${job.company_name ?? ""} ${job.body_excerpt ?? ""}`.toLowerCase();
    for (const kw of profile.keywords) {
      if (kw.trim() && haystack.includes(kw.trim().toLowerCase())) {
        reasons.push(`关键词：${kw.trim()}`);
      }
    }
  }
  return reasons;
}

export function updatePushProfile(profile: PushProfile) {
  ensureHydrated();
  persist({ ...memoryState, profile });
}

export function toggleShortlist(job: RecruitmentListItem): boolean {
  ensureHydrated();
  const exists = memoryState.shortlist.some((item) => item.source_id === job.source_id);
  if (exists) {
    persist({
      ...memoryState,
      shortlist: memoryState.shortlist.filter((item) => item.source_id !== job.source_id),
    });
    return false;
  }
  const entry: ShortlistEntry = {
    source_id: job.source_id,
    title: job.title ?? "未命名招聘记录",
    company_name: job.company_name ?? "未关联单位",
    company_id: job.company_id,
    salary_raw: job.salary_raw,
    locations: job.locations,
    education: job.education,
    job_type_raw: job.job_type_raw,
    published_date: job.published_date,
    deadline_raw: job.deadline_raw,
    detail_url: job.detail_url,
    stage: "considering",
    note: "",
    saved_at: new Date().toISOString(),
  };
  persist({
    ...memoryState,
    shortlist: [entry, ...memoryState.shortlist].slice(0, 500),
  });
  return true;
}

export function updateShortlistEntry(
  sourceId: string,
  patch: Partial<Pick<ShortlistEntry, "stage" | "note">>
) {
  ensureHydrated();
  persist({
    ...memoryState,
    shortlist: memoryState.shortlist.map((entry) =>
      entry.source_id === sourceId ? { ...entry, ...patch } : entry
    ),
  });
}

export function removeShortlistEntry(sourceId: string) {
  ensureHydrated();
  persist({
    ...memoryState,
    shortlist: memoryState.shortlist.filter((entry) => entry.source_id !== sourceId),
  });
}

export function markJobRead(job: Pick<RecruitmentListItem, "source_id" | "title" | "company_name" | "salary_raw" | "published_date">) {
  ensureHydrated();
  const readSet = new Set(memoryState.readIds);
  const alreadyRead = readSet.has(job.source_id);
  const nextReadIds = alreadyRead
    ? memoryState.readIds
    : [job.source_id, ...memoryState.readIds].slice(0, 3000);

  const historyEntry: HistoryEntry = {
    source_id: job.source_id,
    title: job.title ?? "未命名招聘记录",
    company_name: job.company_name ?? "未关联单位",
    salary_raw: job.salary_raw,
    published_date: job.published_date,
    viewed_at: new Date().toISOString(),
  };

  const nextHistory = [
    historyEntry,
    ...memoryState.history.filter((item) => item.source_id !== job.source_id),
  ].slice(0, 50);

  persist({
    ...memoryState,
    readIds: nextReadIds,
    history: nextHistory,
  });
}

export function clearHistory() {
  ensureHydrated();
  persist({ ...memoryState, history: [] });
}

export function importBrowserStateJson(rawText: string): { ok: boolean; message: string } {
  try {
    const parsed = normalizeState(JSON.parse(rawText));
    if (!parsed) {
      return { ok: false, message: "JSON 结构不符合本地状态格式，未覆盖现有数据。" };
    }
    storageCorrupted = false;
    persist(parsed);
    return {
      ok: true,
      message: `已恢复 ${parsed.shortlist.length} 条待投清单与求职订阅偏好。`,
    };
  } catch {
    return { ok: false, message: "JSON 解析失败，请检查备份文件内容。" };
  }
}

export function exportBrowserStateJson(): string {
  ensureHydrated();
  return JSON.stringify(memoryState, null, 2);
}

export const STAGE_LABELS: Record<ShortlistStage, string> = {
  considering: "待评估",
  applied: "已投递",
  interview: "笔试 / 面试中",
  archived: "已结束 / 暂不投",
};
