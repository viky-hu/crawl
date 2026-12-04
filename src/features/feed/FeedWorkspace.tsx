"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BlueprintCorners } from "@/components/ui/BlueprintCorners";
import { Collapse } from "@/components/ui/Collapse";
import {
  AlertIcon,
  BookmarkIcon,
  CloseIcon,
  PipelineIcon,
  SearchIcon,
  SlidersIcon,
} from "@/components/ui/Icons";
import { PillTabs } from "@/components/ui/PillTabs";
import { Sheet } from "@/components/ui/Sheet";
import {
  evaluateProfileMatches,
  isPushProfileConfigured,
  markJobRead,
  toggleShortlist,
  updatePushProfile,
  useBrowserState,
} from "@/lib/client/browser-state";
import {
  formatDateGroupLabel,
  formatSalaryRaw,
  formatTimestamp,
} from "@/lib/contracts/formatters";
import type {
  ApiSuccessEnvelope,
  DataSourceMode,
  JobsQueryResponse,
  RecruitmentDetail,
  RecruitmentListItem,
} from "@/lib/contracts/types";
import { JobDetailBody } from "./JobDetailBody";
import styles from "./feed.module.css";

type FeedViewMode = "all" | "for_me";

export function FeedWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const browserState = useBrowserState();

  const qParam = searchParams.get("q") ?? "";
  const locationParam = searchParams.get("location") ?? "";
  const educationParam = searchParams.get("education") ?? "";
  const jobTypeParam = searchParams.get("jobType") ?? "";
  const salaryParam = searchParams.get("salaryRaw") ?? "";
  const companyParam = searchParams.get("companyId") ?? "";
  const pageParam = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [draftQuery, setDraftQuery] = useState<string | null>(null);
  const searchInput = draftQuery ?? qParam;
  const [viewMode, setViewMode] = useState<FeedViewMode>("all");
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [keywordDraft, setKeywordDraft] = useState("");

  const [dataMode, setDataMode] = useState<DataSourceMode>("demo_fixture");
  const [notice, setNotice] = useState<string | undefined>();
  const [feedData, setFeedData] = useState<JobsQueryResponse | null>(null);
  const [loadedQueryKey, setLoadedQueryKey] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, RecruitmentDetail>>({});
  const [detailErrorMap, setDetailErrorMap] = useState<Record<string, string>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const active = document.activeElement;
      if (
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT")
      ) {
        return;
      }
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const updateUrlParams = useCallback(
    (patch: Record<string, string | null>, resetPage = true) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, val] of Object.entries(patch)) {
        if (!val) next.delete(key);
        else next.set(key, val);
      }
      if (resetPage) next.delete("page");
      const query = next.toString();
      router.replace(query ? `/jobs?${query}` : "/jobs", { scroll: false });
    },
    [router, searchParams]
  );

  const currentQueryKey = useMemo(() => {
    const qs = new URLSearchParams();
    if (qParam) qs.set("q", qParam);
    if (locationParam) qs.set("location", locationParam);
    if (educationParam) qs.set("education", educationParam);
    if (jobTypeParam) qs.set("jobType", jobTypeParam);
    if (salaryParam) qs.set("salaryRaw", salaryParam);
    if (companyParam) qs.set("companyId", companyParam);
    qs.set("page", String(pageParam));
    qs.set("pageSize", "20");
    return qs.toString();
  }, [
    qParam,
    locationParam,
    educationParam,
    jobTypeParam,
    salaryParam,
    companyParam,
    pageParam,
  ]);

  const loading = loadedQueryKey !== currentQueryKey;

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/jobs?${currentQueryKey}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error?.message ?? "加载招聘列表失败");
        }
        return json as ApiSuccessEnvelope<JobsQueryResponse>;
      })
      .then((payload) => {
        if (cancelled) return;
        setFeedData(payload.data);
        setDataMode(payload.meta.data_mode);
        setNotice(payload.meta.notice);
        setErrorMsg(null);
        setLoadedQueryKey(currentQueryKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : "查询失败");
        setLoadedQueryKey(currentQueryKey);
      });

    return () => {
      cancelled = true;
    };
  }, [currentQueryKey]);

  const profileConfigured = isPushProfileConfigured(browserState.profile);

  const decoratedItems = useMemo(() => {
    const raw = feedData?.items ?? [];
    return raw.map((job) => ({
      job,
      reasons: profileConfigured
        ? evaluateProfileMatches(job, browserState.profile)
        : [],
    }));
  }, [feedData, browserState.profile, profileConfigured]);

  const visibleItems = useMemo(() => {
    if (viewMode === "for_me" && profileConfigured) {
      return decoratedItems.filter((entry) => entry.reasons.length > 0);
    }
    return decoratedItems;
  }, [decoratedItems, viewMode, profileConfigured]);

  const matchedForMeCount = useMemo(
    () => decoratedItems.filter((entry) => entry.reasons.length > 0).length,
    [decoratedItems]
  );

  const activeSelectedId = useMemo(() => {
    if (visibleItems.length === 0) return null;
    if (selectedId && visibleItems.some((e) => e.job.source_id === selectedId)) {
      return selectedId;
    }
    return visibleItems[0].job.source_id;
  }, [visibleItems, selectedId]);

  const selectedDetail = activeSelectedId
    ? detailCache[activeSelectedId] ?? null
    : null;
  const detailError = activeSelectedId
    ? detailErrorMap[activeSelectedId] ?? null
    : null;
  const detailLoading = Boolean(
    activeSelectedId && !selectedDetail && !detailError
  );

  useEffect(() => {
    if (!activeSelectedId || detailCache[activeSelectedId]) return;
    let cancelled = false;

    fetch(`/api/jobs/${encodeURIComponent(activeSelectedId)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error?.message ?? "读取岗位详情失败");
        }
        return json as ApiSuccessEnvelope<RecruitmentDetail>;
      })
      .then((payload) => {
        if (cancelled) return;
        setDetailCache((prev) => ({ ...prev, [activeSelectedId]: payload.data }));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setDetailErrorMap((prev) => ({
          ...prev,
          [activeSelectedId]: err instanceof Error ? err.message : "详情加载失败",
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [activeSelectedId, detailCache]);

  const groupedDays = useMemo(() => {
    const baseOffset = ((feedData?.page ?? 1) - 1) * (feedData?.page_size ?? 20);
    const groups: {
      key: string;
      dateLabel: string;
      weekday: string;
      entries: { job: RecruitmentListItem; reasons: string[]; seq: string }[];
    }[] = [];
    const indexMap = new Map<string, number>();

    visibleItems.forEach((entry, idx) => {
      const info = formatDateGroupLabel(entry.job.published_date);
      const seq = String(baseOffset + idx + 1).padStart(2, "0");
      const existingIdx = indexMap.get(info.key);
      if (existingIdx !== undefined) {
        groups[existingIdx].entries.push({ ...entry, seq });
      } else {
        indexMap.set(info.key, groups.length);
        groups.push({ ...info, entries: [{ ...entry, seq }] });
      }
    });
    return groups;
  }, [visibleItems, feedData?.page, feedData?.page_size]);

  const readSet = useMemo(() => new Set(browserState.readIds), [browserState.readIds]);
  const shortlistSet = useMemo(
    () => new Set(browserState.shortlist.map((s) => s.source_id)),
    [browserState.shortlist]
  );

  const handleSelectJob = (job: RecruitmentListItem) => {
    setSelectedId(job.source_id);
    markJobRead(job);
    if (inspectorRef.current) {
      inspectorRef.current.scrollTop = 0;
    }
    if (typeof window !== "undefined" && window.innerWidth <= 920) {
      setDrawerOpen(true);
    }
  };

  const toggleProfileValue = (
    field: "locations" | "educations" | "jobTypes",
    val: string
  ) => {
    const current = browserState.profile[field];
    const next = current.includes(val)
      ? current.filter((item) => item !== val)
      : [...current, val];
    updatePushProfile({ ...browserState.profile, [field]: next });
  };

  const addKeyword = () => {
    const cleaned = keywordDraft.trim();
    if (!cleaned) return;
    if (!browserState.profile.keywords.includes(cleaned)) {
      updatePushProfile({
        ...browserState.profile,
        keywords: [...browserState.profile.keywords, cleaned],
      });
    }
    setKeywordDraft("");
  };

  const activeFilters: { key: string; label: string }[] = [];
  if (qParam) activeFilters.push({ key: "q", label: `关键词：${qParam}` });
  if (locationParam) {
    activeFilters.push({
      key: "location",
      label: locationParam === "__MISSING__" ? "地区：未提供" : locationParam,
    });
  }
  if (educationParam) {
    activeFilters.push({
      key: "education",
      label: educationParam === "__MISSING__" ? "学历：未提供" : educationParam,
    });
  }
  if (jobTypeParam) {
    activeFilters.push({
      key: "jobType",
      label: jobTypeParam === "__MISSING__" ? "类别：未标示" : jobTypeParam,
    });
  }
  if (salaryParam) {
    activeFilters.push({
      key: "salaryRaw",
      label: salaryParam === "__MISSING__" ? "薪资：未标示" : salaryParam,
    });
  }
  if (companyParam) {
    activeFilters.push({
      key: "companyId",
      label: companyParam === "__UNLINKED__" ? "未关联企业" : `企业 #${companyParam}`,
    });
  }

  return (
    <div className={styles.page}>
      {notice ? (
        <div className={styles.noticeBanner}>
          <span className={styles.noticeDot} aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className={styles.headerBand}>
        <header className={styles.headerRow}>
          <div className={styles.headerTitleGroup}>
            <h1 className={styles.headerTitle}>校招推送</h1>
            <span className={styles.headerSubCode}>
              INDEX // {String(feedData?.total ?? 0).padStart(3, "0")} RECORDS
            </span>
          </div>

          <div className={styles.headerMeta}>
            <span className={styles.modeTag}>
              <span
                className={styles.modeDot}
                data-demo={dataMode === "demo_fixture"}
              />
              {dataMode === "sqlite" ? "SQLITE" : "示例数据"}
            </span>
            <span>
              更新于{" "}
              <strong className="mono" style={{ color: "var(--ink)" }}>
                {formatTimestamp(feedData?.latest_collected_at)}
              </strong>
            </span>
            <Link href="/pipeline" className={styles.pipelineLink}>
              <PipelineIcon size={13} />
              <span>采集更新</span>
            </Link>
          </div>
        </header>

        <section className={styles.profileBar} aria-label="推送偏好">
          <div className={styles.profileTopRow}>
            <PillTabs<FeedViewMode>
              ariaLabel="推送视角"
              value={viewMode}
              onChange={(val) => {
                setViewMode(val);
                if (val === "for_me" && !profileConfigured) {
                  setProfileEditorOpen(true);
                }
              }}
              options={[
                {
                  value: "all",
                  label: "全部",
                  count: feedData?.total ?? 0,
                },
                {
                  value: "for_me",
                  label: "为我推送",
                  count: profileConfigured ? matchedForMeCount : undefined,
                },
              ]}
            />

            <div className={styles.profileSummary}>
              <span>
                {profileConfigured
                  ? [
                      ...browserState.profile.locations,
                      ...browserState.profile.educations,
                      ...browserState.profile.jobTypes,
                      ...browserState.profile.keywords,
                    ]
                      .slice(0, 5)
                      .join(" · ")
                  : "未设置推送偏好"}
              </span>
              <button
                type="button"
                className={styles.profileToggleBtn}
                aria-expanded={profileEditorOpen}
                onClick={() => setProfileEditorOpen((v) => !v)}
              >
                <SlidersIcon size={13} />
                <span>{profileEditorOpen ? "收起偏好" : "设置偏好"}</span>
              </button>
            </div>
          </div>

          <Collapse open={profileEditorOpen}>
            <div className={styles.profileEditor}>
              <div>
                <div className={styles.profileFieldLabel}>01 · 意向地区</div>
                <div className={styles.chipGroup}>
                  {(feedData?.facets.locations ?? []).map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      className={styles.toggleChip}
                      data-selected={browserState.profile.locations.includes(loc)}
                      onClick={() => toggleProfileValue("locations", loc)}
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={styles.profileFieldLabel}>02 · 学历要求</div>
                <div className={styles.chipGroup}>
                  {(feedData?.facets.educations ?? []).map((edu) => (
                    <button
                      key={edu}
                      type="button"
                      className={styles.toggleChip}
                      data-selected={browserState.profile.educations.includes(edu)}
                      onClick={() => toggleProfileValue("educations", edu)}
                    >
                      {edu}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={styles.profileFieldLabel}>03 · 职位类别</div>
                <div className={styles.chipGroup}>
                  {(feedData?.facets.jobTypes ?? []).map((jt) => (
                    <button
                      key={jt}
                      type="button"
                      className={styles.toggleChip}
                      data-selected={browserState.profile.jobTypes.includes(jt)}
                      onClick={() => toggleProfileValue("jobTypes", jt)}
                    >
                      {jt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={styles.profileFieldLabel}>04 · 关注词</div>
                <div className={styles.keywordRow}>
                  <input
                    type="text"
                    className={styles.textInput}
                    value={keywordDraft}
                    placeholder="输入关键词"
                    onChange={(e) => setKeywordDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addKeyword();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className={styles.smallPrimaryBtn}
                    onClick={addKeyword}
                  >
                    添加
                  </button>
                </div>
                {browserState.profile.keywords.length > 0 ? (
                  <div className={styles.chipGroup} style={{ marginTop: 8 }}>
                    {browserState.profile.keywords.map((kw) => (
                      <span key={kw} className={styles.activeChip}>
                        {kw}
                        <button
                          type="button"
                          aria-label={`移除 ${kw}`}
                          onClick={() =>
                            updatePushProfile({
                              ...browserState.profile,
                              keywords: browserState.profile.keywords.filter(
                                (item) => item !== kw
                              ),
                            })
                          }
                        >
                          <CloseIcon size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </Collapse>
        </section>
      </div>

      <section className={styles.toolbar} aria-label="检索与筛选">
        <form
          className={styles.toolbarRow}
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = searchInput.trim() || null;
            setDraftQuery(null);
            updateUrlParams({ q: trimmed });
          }}
        >
          <div className={styles.searchWrap}>
            <span className={styles.searchIcon}>
              <SearchIcon size={14} />
            </span>
            <input
              ref={searchInputRef}
              type="text"
              className={styles.searchInput}
              value={searchInput}
              onChange={(e) => setDraftQuery(e.target.value)}
              placeholder="检索岗位标题、发布单位或招聘正文…"
              aria-label="关键词搜索"
            />
            <span className={styles.searchShortcut}>
              {searchInput ? (
                <button
                  type="button"
                  className={styles.clearIconBtn}
                  aria-label="清空"
                  onClick={() => {
                    setDraftQuery(null);
                    updateUrlParams({ q: null });
                  }}
                >
                  <CloseIcon size={13} />
                </button>
              ) : (
                <kbd className={styles.kbdHint}>/</kbd>
              )}
            </span>
          </div>

          <select
            className={styles.selectInput}
            aria-label="地区"
            value={locationParam}
            onChange={(e) => updateUrlParams({ location: e.target.value || null })}
          >
            <option value="">全部地区</option>
            {(feedData?.facets.locations ?? []).map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
            <option value="__MISSING__">未提供地区</option>
          </select>

          <select
            className={styles.selectInput}
            aria-label="学历"
            value={educationParam}
            onChange={(e) => updateUrlParams({ education: e.target.value || null })}
          >
            <option value="">全部学历</option>
            {(feedData?.facets.educations ?? []).map((edu) => (
              <option key={edu} value={edu}>
                {edu}
              </option>
            ))}
          </select>

          <select
            className={styles.selectInput}
            aria-label="职位类别"
            value={jobTypeParam}
            onChange={(e) => updateUrlParams({ jobType: e.target.value || null })}
          >
            <option value="">全部类别</option>
            {(feedData?.facets.jobTypes ?? []).map((jt) => (
              <option key={jt} value={jt}>
                {jt}
              </option>
            ))}
          </select>

          <select
            className={styles.selectInput}
            aria-label="薪资"
            value={salaryParam}
            onChange={(e) => updateUrlParams({ salaryRaw: e.target.value || null })}
          >
            <option value="">全部薪资</option>
            {(feedData?.facets.salaries ?? []).map((sal) => (
              <option key={sal} value={sal}>
                {sal}
              </option>
            ))}
            <option value="__MISSING__">未标示薪资</option>
          </select>

          <button type="submit" className={styles.smallPrimaryBtn}>
            检索
          </button>
        </form>

        <div className={styles.activeBar}>
          <div className={styles.activeChips}>
            <span>
              当前页 <strong className="mono">{visibleItems.length}</strong> 条
              {feedData ? (
                <>
                  {" "}
                  / 共 <strong className="mono">{feedData.total}</strong> 条
                </>
              ) : null}
            </span>
            {activeFilters.map((chip) => (
              <span key={chip.key} className={styles.activeChip}>
                {chip.label}
                <button
                  type="button"
                  aria-label={`移除 ${chip.label}`}
                  onClick={() => {
                    if (chip.key === "q") setDraftQuery(null);
                    updateUrlParams({ [chip.key]: null });
                  }}
                >
                  <CloseIcon size={12} />
                </button>
              </span>
            ))}
          </div>

          {activeFilters.length > 0 ? (
            <button
              type="button"
              className={styles.smallBtn}
              onClick={() => {
                setDraftQuery(null);
                router.replace("/jobs", { scroll: false });
              }}
            >
              清空条件
            </button>
          ) : null}
        </div>
      </section>

      <div className={styles.workspaceSplit}>
        <section className={styles.feedColumn} aria-label="招聘目录列表">
          {loading ? (
            <div className={styles.stateCard}>
              <BlueprintCorners />
              <p className={styles.stateTitle}>正在载入招聘目录…</p>
            </div>
          ) : errorMsg ? (
            <div className={styles.stateCard}>
              <BlueprintCorners />
              <AlertIcon size={20} />
              <p className={styles.stateTitle}>加载失败</p>
              <span>{errorMsg}</span>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className={styles.stateCard}>
              <BlueprintCorners showTicks />
              <p className={styles.stateTitle}>
                {viewMode === "for_me" && !profileConfigured
                  ? "还没有设置推送偏好"
                  : "没有匹配的招聘记录"}
              </p>
              <span>
                {viewMode === "for_me" && !profileConfigured
                  ? "点击“设置偏好”勾选意向地区、学历或关注词。"
                  : "试试放宽筛选条件，或切回全部目录。"}
              </span>
              {viewMode === "for_me" ? (
                <button
                  type="button"
                  className={styles.smallPrimaryBtn}
                  onClick={() => setViewMode("all")}
                >
                  查看全部
                </button>
              ) : null}
            </div>
          ) : (
            <>
              {groupedDays.map((group) => (
                <div key={group.key} className={styles.dayGroup}>
                  <div className={styles.dayHeader}>
                    <div>
                      <span className={styles.dayDate}>
                        {group.dateLabel.replace(/-/g, ".")}
                      </span>
                      {group.weekday ? (
                        <span className={styles.dayWeekday}>{group.weekday}</span>
                      ) : null}
                    </div>
                    <span className={styles.dayCount}>
                      {String(group.entries.length).padStart(2, "0")} 条
                    </span>
                  </div>

                  {group.entries.map(({ job, reasons, seq }) => {
                    const isSelected = job.source_id === activeSelectedId;
                    const isRead = readSet.has(job.source_id);
                    const isSaved = shortlistSet.has(job.source_id);
                    const salary = formatSalaryRaw(job.salary_raw);
                    const foldedLocations =
                      job.locations.length > 2
                        ? `${job.locations.slice(0, 2).join("/")} +${
                            job.locations.length - 2
                          }`
                        : job.locations.join("/") || "地区未提供";
                    const eduText =
                      job.education.length > 0
                        ? job.education.join("/")
                        : "学历未提供";

                    return (
                      <div
                        key={job.source_id}
                        data-card-key={job.source_id}
                        data-selected={isSelected}
                        data-read={isRead}
                        className={styles.jobRow}
                        onClick={() => handleSelectJob(job)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSelectJob(job);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                      >
                        <div className={styles.jobIndexCol}>
                          <span className={styles.jobIndex}>{seq}</span>
                        </div>

                        <div className={styles.jobBodyCol}>
                          <div className={styles.jobTopLine}>
                            <h2 className={styles.jobTitle}>
                              {job.title ?? "未命名招聘记录"}
                            </h2>
                            <span
                              className={styles.salaryText}
                              data-missing={salary.isMissing}
                            >
                              {salary.text}
                            </span>
                          </div>

                          <div className={styles.jobMetaLine}>
                            <div className={styles.jobInlineFacts}>
                              {job.company_id ? (
                                <Link
                                  href={`/companies/${job.company_id}`}
                                  className={styles.companyNameLink}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {job.company_name ?? `企业 #${job.company_id}`}
                                </Link>
                              ) : (
                                <span className={styles.companyNameLink}>
                                  {job.company_name ?? "未关联企业"}
                                </span>
                              )}
                              <span className={styles.metaSep} aria-hidden="true">
                                ·
                              </span>
                              <span>{foldedLocations}</span>
                              <span className={styles.metaSep} aria-hidden="true">
                                ·
                              </span>
                              <span>{eduText}</span>
                              {job.job_type_raw ? (
                                <>
                                  <span className={styles.metaSep} aria-hidden="true">
                                    ·
                                  </span>
                                  <span>{job.job_type_raw}</span>
                                </>
                              ) : null}
                            </div>

                            <button
                              type="button"
                              className={styles.bookmarkBtn}
                              data-saved={isSaved}
                              aria-label={isSaved ? "移出待投" : "加入待投"}
                              title={isSaved ? "移出待投" : "加入待投"}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleShortlist(job);
                              }}
                            >
                              <BookmarkIcon size={14} filled={isSaved} />
                            </button>
                          </div>

                          {job.match_source === "body" || reasons.length > 0 ? (
                            <div className={styles.jobSignalRow}>
                              {job.match_source === "body" ? (
                                <span className={styles.signalTag}>正文命中</span>
                              ) : null}
                              {reasons.slice(0, 2).map((reason) => (
                                <span key={reason} className={styles.signalTagAccent}>
                                  命中 · {reason.replace(/^[^：]+：/, "")}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}

              {feedData && feedData.total_pages > 1 ? (
                <div className={styles.paginationBar}>
                  <span className="mono">
                    PAGE {String(feedData.page).padStart(2, "0")} /{" "}
                    {String(feedData.total_pages).padStart(2, "0")}
                  </span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className={styles.smallBtn}
                      disabled={feedData.page <= 1}
                      onClick={() =>
                        updateUrlParams({ page: String(feedData.page - 1) }, false)
                      }
                    >
                      ← 上一页
                    </button>
                    <button
                      type="button"
                      className={styles.smallBtn}
                      disabled={feedData.page >= feedData.total_pages}
                      onClick={() =>
                        updateUrlParams({ page: String(feedData.page + 1) }, false)
                      }
                    >
                      下一页 →
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>

        <aside
          ref={inspectorRef}
          className={styles.inspectorColumn}
          aria-label="岗位说明书详情"
        >
          {detailLoading && !selectedDetail ? (
            <div className={styles.stateCard}>
              <BlueprintCorners />
              <p className={styles.stateTitle}>加载岗位详情…</p>
            </div>
          ) : detailError ? (
            <div className={styles.stateCard}>
              <BlueprintCorners />
              <AlertIcon size={20} />
              <p className={styles.stateTitle}>无法加载详情</p>
              <span>{detailError}</span>
            </div>
          ) : selectedDetail ? (
            <JobDetailBody job={selectedDetail} showExpandLink />
          ) : (
            <div className={styles.stateCard}>
              <BlueprintCorners showTicks />
              <p className={styles.stateTitle}>选择左侧目录条目检视详情</p>
            </div>
          )}
        </aside>
      </div>

      <Sheet
        open={drawerOpen && Boolean(selectedDetail)}
        onClose={() => setDrawerOpen(false)}
        kicker={selectedDetail ? `RECORD #${selectedDetail.source_id}` : undefined}
        title={selectedDetail?.title ?? "岗位详情"}
      >
        {selectedDetail ? <JobDetailBody job={selectedDetail} showExpandLink /> : null}
      </Sheet>
    </div>
  );
}
