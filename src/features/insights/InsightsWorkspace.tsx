"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BlueprintCorners } from "@/components/ui/BlueprintCorners";
import { ChevronRightIcon, CloseIcon } from "@/components/ui/Icons";
import { Sheet } from "@/components/ui/Sheet";
import { formatTimestamp } from "@/lib/contracts/formatters";
import type {
  ApiSuccessEnvelope,
  CompanyDossierResponse,
  DistributionBucket,
  MonthlyBucket,
  StatsResponse,
} from "@/lib/contracts/types";
import { CompanyDossierBody } from "./CompanyDossierBody";
import styles from "./insights.module.css";

const MONO_TONE_CLASSES = [
  styles.tone0,
  styles.tone1,
  styles.tone2,
  styles.tone3,
  styles.tone4,
  styles.tone5,
];

interface ActiveSlice {
  location?: string;
  education?: string;
  jobType?: string;
  salaryRaw?: string;
}

function HorizontalBarChart({
  buckets,
  activeValue,
  onSelect,
}: {
  buckets: DistributionBucket[];
  activeValue?: string;
  onSelect?: (filterValue: string) => void;
}) {
  const maxVal = Math.max(1, ...buckets.map((b) => b.count));
  const topNonMissingIdx = buckets.findIndex((b) => !b.is_missing);

  if (buckets.length === 0) {
    return <p className={styles.chartNote}>暂无数据。</p>;
  }

  return (
    <div className={styles.barList}>
      {buckets.map((bucket, idx) => {
        const val = bucket.filter_value ?? bucket.label;
        const isActive = activeValue === val;
        const isDimmed = Boolean(activeValue && !isActive);
        const pct = Math.max(4, Math.round((bucket.count / maxVal) * 100));
        const highlightVermilion =
          isActive || (!activeValue && !bucket.is_missing && idx === topNonMissingIdx);

        return (
          <button
            key={`${bucket.label}-${val}`}
            type="button"
            className={styles.barRow}
            data-active={isActive}
            data-dimmed={isDimmed}
            disabled={!onSelect}
            onClick={() => onSelect?.(val)}
            title={`${bucket.label}：${bucket.count} 条`}
          >
            <span className={styles.barLabel} data-missing={Boolean(bucket.is_missing)}>
              {bucket.label}
            </span>
            <span className={styles.barTrack}>
              <span
                className={styles.barFill}
                data-missing={Boolean(bucket.is_missing)}
                data-highlight={highlightVermilion}
                style={{ width: `${pct}%` }}
              />
            </span>
            <span className={styles.barCount}>{bucket.count}</span>
          </button>
        );
      })}
    </div>
  );
}

function MonthlySvgLineChart({ data }: { data: MonthlyBucket[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return <p className={styles.chartNote}>暂无有效发布日期。</p>;
  }

  const width = 460;
  const height = 172;
  const padL = 34;
  const padR = 24;
  const padT = 24;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxY = Math.max(1, ...data.map((d) => d.count));

  const points = data.map((d, i) => {
    const x =
      data.length === 1
        ? padL + innerW / 2
        : padL + (i / (data.length - 1)) * innerW;
    const y = padT + innerH - (d.count / maxY) * innerH;
    return { ...d, x, y };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(" ");
  const area = `${padL},${padT + innerH} ${polyline} ${points[points.length - 1].x},${padT + innerH}`;

  return (
    <div className={styles.svgWrap}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", height: "auto", display: "block" }}
        role="img"
        aria-label="已采集样本的发布月份分布"
      >
        <defs>
          <pattern
            id="insights-hatch-45"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke="#282828"
              strokeWidth="1"
              strokeOpacity="0.22"
            />
          </pattern>
        </defs>

        {[0, 0.5, 1].map((ratio) => {
          const y = padT + innerH - ratio * innerH;
          const label = Math.round(maxY * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#B3B3AF"
                strokeOpacity={ratio === 0 ? "0.95" : "0.55"}
                strokeDasharray={ratio === 0 ? undefined : "3 3"}
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                fontSize="10"
                fontFamily="var(--font-mono)"
                fill="rgba(40, 40, 40, 0.52)"
              >
                {label}
              </text>
            </g>
          );
        })}

        {points.length > 1 ? (
          <>
            <polygon points={area} fill="url(#insights-hatch-45)" />
            <polyline
              points={polyline}
              fill="none"
              stroke="#282828"
              strokeWidth="1.75"
            />
          </>
        ) : null}

        {points.map((pt, idx) => {
          const active = hoveredIdx === idx;
          const isLatest = idx === points.length - 1 && hoveredIdx === null;
          const accentPoint = active || isLatest;
          return (
            <g
              key={pt.month}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{ cursor: "pointer" }}
            >
              {active ? (
                <line
                  x1={pt.x}
                  y1={padT}
                  x2={pt.x}
                  y2={padT + innerH}
                  stroke="#FA3600"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
              ) : null}
              <rect
                x={pt.x - (accentPoint ? 4 : 3)}
                y={pt.y - (accentPoint ? 4 : 3)}
                width={accentPoint ? 8 : 6}
                height={accentPoint ? 8 : 6}
                fill={accentPoint ? "#FA3600" : "#F4F4ED"}
                stroke={accentPoint ? "#FA3600" : "#282828"}
                strokeWidth="1.5"
              />
              <text
                x={pt.x}
                y={pt.y - 10}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill={accentPoint ? "#FA3600" : "#282828"}
              >
                {pt.count}
              </text>
              <text
                x={pt.x}
                y={height - 10}
                textAnchor="middle"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="rgba(40, 40, 40, 0.65)"
              >
                {pt.month}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function InsightsWorkspace() {
  const [slice, setSlice] = useState<ActiveSlice>({});
  const [hoveredRibbon, setHoveredRibbon] = useState<string | null>(null);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [notice, setNotice] = useState<string | undefined>();
  const [loadedSliceKey, setLoadedSliceKey] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [companySheetId, setCompanySheetId] = useState<string | null>(null);
  const [companyDossier, setCompanyDossier] = useState<CompanyDossierResponse | null>(
    null
  );
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);

  const currentSliceKey = useMemo(() => {
    const qs = new URLSearchParams();
    if (slice.location) qs.set("location", slice.location);
    if (slice.education) qs.set("education", slice.education);
    if (slice.jobType) qs.set("jobType", slice.jobType);
    if (slice.salaryRaw) qs.set("salaryRaw", slice.salaryRaw);
    return qs.toString();
  }, [slice]);

  const loading = loadedSliceKey !== currentSliceKey;
  const dossierLoading = Boolean(companySheetId && loadedCompanyId !== companySheetId);

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/stats?${currentSliceKey}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "统计查询失败");
        return json as ApiSuccessEnvelope<StatsResponse>;
      })
      .then((payload) => {
        if (cancelled) return;
        setStats(payload.data);
        setNotice(payload.meta.notice);
        setErrorMsg(null);
        setLoadedSliceKey(currentSliceKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : "统计加载失败");
        setLoadedSliceKey(currentSliceKey);
      });

    return () => {
      cancelled = true;
    };
  }, [currentSliceKey]);

  useEffect(() => {
    if (!companySheetId) return;
    let cancelled = false;

    fetch(`/api/companies/${encodeURIComponent(companySheetId)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "读取企业档案失败");
        return json as ApiSuccessEnvelope<CompanyDossierResponse>;
      })
      .then((payload) => {
        if (cancelled) return;
        setCompanyDossier(payload.data);
        setLoadedCompanyId(companySheetId);
      })
      .catch(() => {
        if (cancelled) return;
        setCompanyDossier(null);
        setLoadedCompanyId(companySheetId);
      });

    return () => {
      cancelled = true;
    };
  }, [companySheetId]);

  const toggleSlice = (key: keyof ActiveSlice, val: string) => {
    setSlice((prev) => ({
      ...prev,
      [key]: prev[key] === val ? undefined : val,
    }));
  };

  const hasSlice = Boolean(
    slice.location || slice.education || slice.jobType || slice.salaryRaw
  );

  const feedDrillHref = useMemo(() => {
    const qs = new URLSearchParams();
    if (slice.location) qs.set("location", slice.location);
    if (slice.education) qs.set("education", slice.education);
    if (slice.jobType) qs.set("jobType", slice.jobType);
    if (slice.salaryRaw) qs.set("salaryRaw", slice.salaryRaw);
    const q = qs.toString();
    return q ? `/jobs?${q}` : "/jobs";
  }, [slice]);

  const ribbonTotal = useMemo(
    () =>
      (stats?.job_type_distribution ?? []).reduce((sum, b) => sum + b.count, 0),
    [stats]
  );

  return (
    <div className={styles.page}>
      {notice ? <div className={styles.noticeBanner}>{notice}</div> : null}

      <header className={styles.header}>
        <div>
          <span className="kicker">01 // MARKET & EMPLOYER TELEMETRY</span>
          <h1 className={styles.title} style={{ marginTop: 4 }}>
            行情洞察
          </h1>
          <p className={styles.sub}>
            基于本地已采集样本统计（不代表全网市场）；点击任意条柱或比例分段可联动筛选并一键下钻至校招推送。
          </p>
        </div>
      </header>

      {hasSlice && stats ? (
        <div className={styles.drillBar}>
          <div className={styles.drillInfo}>
            <strong className="mono">
              已选条件 · {stats.scope.filtered_recruitments} 条
            </strong>
            {slice.salaryRaw ? (
              <span className={`${styles.drillTag} mono`}>
                {slice.salaryRaw === "__MISSING__" ? "未标示薪资" : slice.salaryRaw}
              </span>
            ) : null}
            {slice.location ? (
              <span className={styles.drillTag}>
                {slice.location === "__MISSING__" ? "未提供地区" : slice.location}
              </span>
            ) : null}
            {slice.jobType ? (
              <span className={styles.drillTag}>
                {slice.jobType === "__MISSING__" ? "未标示类别" : slice.jobType}
              </span>
            ) : null}
            {slice.education ? (
              <span className={styles.drillTag}>{slice.education}</span>
            ) : null}
          </div>
          <div className={styles.drillActions}>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={() => setSlice({})}
            >
              <CloseIcon size={12} />
              <span>重置</span>
            </button>
            <Link href={feedDrillHref} className={styles.primaryLinkBtn}>
              <span>查看这 {stats.scope.filtered_recruitments} 条岗位</span>
              <ChevronRightIcon size={14} />
            </Link>
          </div>
        </div>
      ) : null}

      {loading && !stats ? (
        <p className={styles.chartNote}>正在载入统计样本…</p>
      ) : errorMsg ? (
        <p className={styles.chartNote}>{errorMsg}</p>
      ) : stats ? (
        <>
          <div className={styles.kpiWrap}>
            <BlueprintCorners showTicks />
            <dl className={styles.kpiGrid}>
              <div className={styles.kpiCell}>
                <dt className={styles.kpiLabel}>去重招聘记录</dt>
                <dd className={`${styles.kpiNumber} tabular-nums`}>
                  {stats.scope.filtered_recruitments}
                </dd>
              </div>
              <div className={styles.kpiCell}>
                <dt className={styles.kpiLabel}>关联发布单位</dt>
                <dd className={`${styles.kpiNumber} tabular-nums`}>
                  {stats.scope.distinct_companies}
                </dd>
              </div>
              <div className={styles.kpiCell}>
                <dt className={styles.kpiLabel}>已采企业资料</dt>
                <dd className={`${styles.kpiNumber} tabular-nums`}>
                  {stats.scope.companies_with_profile}
                </dd>
                {stats.scope.companies_without_profile > 0 ? (
                  <span className={styles.kpiHint}>
                    另有 {stats.scope.companies_without_profile} 家未采
                  </span>
                ) : null}
              </div>
              <div className={styles.kpiCell}>
                <dt className={styles.kpiLabel}>样本发布窗口</dt>
                <dd className={`${styles.kpiDateRange} mono`}>
                  {stats.scope.earliest_published_date ?? "—"} 至{" "}
                  {stats.scope.latest_published_date ?? "—"}
                </dd>
                <span className={styles.kpiHint}>
                  采集于 {formatTimestamp(stats.scope.latest_collected_at)}
                </span>
              </div>
            </dl>
          </div>

          <section className={styles.ribbonCard} aria-label="职位类别占比">
            <div className={styles.ribbonHeader}>
              <span className={styles.ribbonTitle}>职位类别比例构成</span>
              <span className={styles.chartNote}>悬停预览 · 点击锁定下钻</span>
            </div>
            <div className={styles.ribbonTrack}>
              {stats.job_type_distribution.map((bucket, idx) => {
                const val = bucket.filter_value ?? bucket.label;
                const active = slice.jobType === val;
                const dimmed =
                  (hoveredRibbon !== null && hoveredRibbon !== val) ||
                  (Boolean(slice.jobType) && !active);
                const toneClass = bucket.is_missing
                  ? styles.toneMissing
                  : MONO_TONE_CLASSES[idx % MONO_TONE_CLASSES.length];
                return (
                  <button
                    key={val}
                    type="button"
                    className={`${styles.ribbonSegment} ${toneClass}`}
                    data-active={active}
                    data-dimmed={dimmed}
                    style={{ flexGrow: bucket.count }}
                    title={`${bucket.label}：${bucket.count} 条`}
                    onMouseEnter={() => setHoveredRibbon(val)}
                    onMouseLeave={() => setHoveredRibbon(null)}
                    onClick={() => toggleSlice("jobType", val)}
                  />
                );
              })}
            </div>
            <div className={styles.ribbonLegend}>
              {stats.job_type_distribution.map((bucket, idx) => {
                const val = bucket.filter_value ?? bucket.label;
                const pct =
                  ribbonTotal > 0 ? Math.round((bucket.count / ribbonTotal) * 100) : 0;
                const toneClass = bucket.is_missing
                  ? styles.toneMissing
                  : MONO_TONE_CLASSES[idx % MONO_TONE_CLASSES.length];
                return (
                  <button
                    key={val}
                    type="button"
                    className={styles.legendItem}
                    data-active={slice.jobType === val}
                    onMouseEnter={() => setHoveredRibbon(val)}
                    onMouseLeave={() => setHoveredRibbon(null)}
                    onClick={() => toggleSlice("jobType", val)}
                  >
                    <span className={`${styles.legendSwatch} ${toneClass}`} />
                    <span>{bucket.label}</span>
                    <span className="mono" style={{ color: "var(--ink-4)" }}>
                      {pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className={styles.chartGrid}>
            <section className={styles.chartCard} data-accent="true">
              <div className={styles.chartTitleRow}>
                <h2 className={styles.chartTitle}>源站标示薪资分布</h2>
                <span className={styles.chartNote}>按原文分组 · 不造均薪</span>
              </div>
              <HorizontalBarChart
                buckets={stats.salary_distribution}
                activeValue={slice.salaryRaw}
                onSelect={(val) => toggleSlice("salaryRaw", val)}
              />
            </section>

            <section className={styles.chartCard} data-accent="true">
              <div className={styles.chartTitleRow}>
                <h2 className={styles.chartTitle}>工作地区分布</h2>
                <span className={styles.chartNote}>多地区分别计数</span>
              </div>
              <HorizontalBarChart
                buckets={stats.location_distribution}
                activeValue={slice.location}
                onSelect={(val) => toggleSlice("location", val)}
              />
            </section>

            <section className={styles.chartCard}>
              <div className={styles.chartTitleRow}>
                <h2 className={styles.chartTitle}>职位类别分布</h2>
                <span className={styles.chartNote}>源站明确分类字段</span>
              </div>
              <HorizontalBarChart
                buckets={stats.job_type_distribution}
                activeValue={slice.jobType}
                onSelect={(val) => toggleSlice("jobType", val)}
              />
            </section>

            <section className={styles.chartCard}>
              <div className={styles.chartTitleRow}>
                <h2 className={styles.chartTitle}>样本发布月份</h2>
                <span className={styles.chartNote}>按源站发布日期</span>
              </div>
              <MonthlySvgLineChart data={stats.monthly_published} />
            </section>
          </div>

          <div className={styles.chartGrid}>
            <section className={styles.chartCard} data-accent="true">
              <div className={styles.chartTitleRow}>
                <h2 className={styles.chartTitle}>活跃发布单位排行</h2>
                <span className={styles.chartNote}>按在库去重记录数</span>
              </div>

              <div className={styles.rankList}>
                {stats.top_companies.map((item, idx) => (
                  <button
                    key={item.company_id ?? `unlinked-${idx}`}
                    type="button"
                    className={styles.rankRow}
                    data-top={idx === 0 && !item.is_unlinked}
                    data-unlinked={Boolean(item.is_unlinked)}
                    disabled={Boolean(item.is_unlinked)}
                    onClick={() => {
                      if (item.company_id) setCompanySheetId(item.company_id);
                    }}
                  >
                    <span className={styles.rankNo}>
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className={styles.rankName}>{item.company_name}</div>
                      {!item.is_unlinked ? (
                        <div className={styles.rankSub}>
                          {item.profile_available
                            ? [item.nature_raw, item.industry_raw]
                                .filter(Boolean)
                                .join(" · ")
                            : "暂无企业资料"}
                        </div>
                      ) : null}
                    </div>
                    <span className={styles.rankCountBadge}>{item.job_count}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className={styles.chartCard}>
              <div className={styles.chartTitleRow}>
                <h2 className={styles.chartTitle}>企业性质与行业</h2>
                <span className={styles.chartNote}>
                  已采 {stats.scope.companies_with_profile} 家去重单位
                </span>
              </div>

              <div>
                <div className={styles.subSectionLabel}>01 · 单位性质</div>
                <HorizontalBarChart buckets={stats.company_nature_distribution} />
              </div>

              <div>
                <div className={styles.subSectionLabel}>02 · 所属行业</div>
                <HorizontalBarChart buckets={stats.company_industry_distribution} />
              </div>

              {stats.scope.companies_without_profile > 0 ? (
                <div className={styles.coverageFoot}>
                  另有 <strong className="mono">{stats.scope.companies_without_profile}</strong> 家单位未采集主页资料，未计入以上分类。
                </div>
              ) : null}
            </section>
          </div>
        </>
      ) : null}

      <Sheet
        open={Boolean(companySheetId)}
        onClose={() => {
          setCompanySheetId(null);
          setCompanyDossier(null);
        }}
        kicker={companySheetId ? `EMPLOYER #${companySheetId}` : undefined}
        title={companyDossier?.company_name ?? "企业档案"}
      >
        {dossierLoading ? (
          <p className={styles.chartNote}>加载企业档案中…</p>
        ) : companyDossier ? (
          <CompanyDossierBody dossier={companyDossier} showFullPageLink />
        ) : (
          <p className={styles.chartNote}>未找到该企业记录。</p>
        )}
      </Sheet>
    </div>
  );
}
