"use client";

import { useEffect, useMemo, useState } from "react";
import { AppLink } from "@/components/navigation/AppLink";
import { BlueprintCorners } from "@/components/ui/BlueprintCorners";
import {
  BookmarkIcon,
  BuildingIcon,
  ChevronRightIcon,
  CloseIcon,
} from "@/components/ui/Icons";
import { PillTabs } from "@/components/ui/PillTabs";
import { Sheet } from "@/components/ui/Sheet";
import { JobDetailBody } from "@/features/feed/JobDetailBody";
import {
  fetchCompanyDossier,
  fetchJobDetail,
  fetchJobsFeed,
  fetchStatsSlice,
} from "@/lib/client/api-client";
import {
  markJobRead,
  toggleShortlist,
  useBrowserState,
} from "@/lib/client/browser-state";
import { formatSalaryRaw } from "@/lib/contracts/formatters";
import type {
  CompanyDossierResponse,
  DistributionBucket,
  MonthlyBucket,
  RecruitmentDetail,
  RecruitmentListItem,
  StatsResponse,
  TopCompanyBucket,
} from "@/lib/contracts/types";
import { CompanyDossierBody } from "./CompanyDossierBody";
import styles from "./insights.module.css";

type InsightLens = "salary" | "location" | "jobType" | "monthly" | "employer";

interface FocalSelection {
  lens: InsightLens;
  value: string;
  label: string;
}

const DONUT_PALETTE = [
  "#282828",
  "#5a5a54",
  "#8c8c84",
  "#b5b5ac",
  "#3d3d39",
  "#73736c",
];

const RIBBON_TONE_CLASSES = [
  styles.tone0,
  styles.tone1,
  styles.tone2,
  styles.tone3,
  styles.tone4,
  styles.tone5,
];

function formatWindowSpan(earliest: string | null, latest: string | null): string {
  if (!earliest && !latest) return "—";
  const a = earliest ? earliest.slice(0, 7).replace("-", ".") : "—";
  const b = latest ? latest.slice(0, 7).replace("-", ".") : "—";
  return a === b ? a : `${a} – ${b}`;
}

/* ============================================================================
   1. SALARY LENS — Architectural Vertical Column Staircase
   ============================================================================ */
function SalaryColumnChart({
  buckets,
  totalJobs,
  activeValue,
  onSelect,
}: {
  buckets: DistributionBucket[];
  totalJobs: number;
  activeValue: string | null;
  onSelect: (value: string, label: string) => void;
}) {
  const maxVal = Math.max(1, ...buckets.map((b) => b.count));
  const missingCount = buckets.find((b) => b.is_missing)?.count ?? 0;
  const labeledCount = Math.max(0, totalJobs - missingCount);
  const labeledPct = totalJobs > 0 ? Math.round((labeledCount / totalJobs) * 100) : 0;

  return (
    <div className={styles.visualBody}>
      <div className={styles.visualHead}>
        <div>
          <h2 className={styles.visualTitle}>源站标示薪资阶梯</h2>
          <p className={styles.visualHint}>
            严格按源站原始薪资文本分组，不估算均薪；点击任一柱体可在右侧实时查看对应岗位。
          </p>
        </div>
        <span className={styles.visualTag}>VERBATIM // SALARY</span>
      </div>

      <div className={styles.columnCanvasWrap}>
        <BlueprintCorners />
        <div className={styles.columnPlot}>
          <div className={styles.columnGridLines} aria-hidden="true">
            <span>{maxVal}</span>
            <span>{Math.ceil(maxVal / 2)}</span>
            <span>0</span>
          </div>

          <div className={styles.columnBarsArea}>
            {buckets.map((bucket) => {
              const val = bucket.filter_value ?? bucket.label;
              const isActive = activeValue === val;
              const isDimmed = Boolean(activeValue && !isActive);
              const heightPct = Math.max(8, Math.round((bucket.count / maxVal) * 100));
              const sharePct =
                totalJobs > 0 ? Math.round((bucket.count / totalJobs) * 100) : 0;

              return (
                <button
                  key={val}
                  type="button"
                  className={styles.columnItem}
                  data-active={isActive}
                  data-dimmed={isDimmed}
                  data-missing={Boolean(bucket.is_missing)}
                  onClick={() => onSelect(val, bucket.label)}
                  title={`${bucket.label}：${bucket.count} 条（占 ${sharePct}%）`}
                >
                  <div className={styles.columnBarStage}>
                    <div className={styles.columnBarPlotInner}>
                      <div
                        className={styles.columnMetricTop}
                        style={{ bottom: `calc(${heightPct}% + 6px)` }}
                      >
                        <span className={styles.columnCount}>{bucket.count}</span>
                        <span className={styles.columnPct}>{sharePct}%</span>
                      </div>
                      <div
                        className={styles.columnBar}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                  </div>
                  <span className={styles.columnLabel}>{bucket.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <dl className={styles.specFooterGrid}>
        <div className={styles.specFooterCell}>
          <dt>已标明薪资</dt>
          <dd className="mono">
            {labeledCount} 条 <span className={styles.specMuted}>({labeledPct}%)</span>
          </dd>
        </div>
        <div className={styles.specFooterCell}>
          <dt>未标示薪资</dt>
          <dd className="mono">{missingCount} 条</dd>
        </div>
        <div className={styles.specFooterCell}>
          <dt>薪资档位数</dt>
          <dd className="mono">{buckets.length} 组原文</dd>
        </div>
      </dl>
    </div>
  );
}

/* ============================================================================
   2. LOCATION LENS — Proportional Architectural City Tile Matrix
   ============================================================================ */
function LocationMatrixChart({
  buckets,
  totalJobs,
  activeValue,
  onSelect,
}: {
  buckets: DistributionBucket[];
  totalJobs: number;
  activeValue: string | null;
  onSelect: (value: string, label: string) => void;
}) {
  const maxVal = Math.max(1, ...buckets.map((b) => b.count));

  return (
    <div className={styles.visualBody}>
      <div className={styles.visualHead}>
        <div>
          <h2 className={styles.visualTitle}>工作地区分布矩阵</h2>
          <p className={styles.visualHint}>
            多地区公告对各地分别计数（合计可能高于总岗位数）；点击城市块在右侧查看对应岗位。
          </p>
        </div>
        <span className={styles.visualTag}>GEO // MATRIX</span>
      </div>

      <div className={styles.matrixWrap}>
        <BlueprintCorners />
        <div className={styles.cityGrid}>
          {buckets.map((bucket, idx) => {
            const val = bucket.filter_value ?? bucket.label;
            const isActive = activeValue === val;
            const isDimmed = Boolean(activeValue && !isActive);
            const isPrimary = idx < 2 && !bucket.is_missing;
            const relPct = Math.max(8, Math.round((bucket.count / maxVal) * 100));
            const sharePct =
              totalJobs > 0 ? Math.round((bucket.count / totalJobs) * 100) : 0;

            return (
              <button
                key={val}
                type="button"
                className={styles.cityTile}
                data-primary={isPrimary}
                data-active={isActive}
                data-dimmed={isDimmed}
                data-missing={Boolean(bucket.is_missing)}
                onClick={() => onSelect(val, bucket.label)}
              >
                <div className={styles.cityTileTop}>
                  <span className={styles.cityTileCode}>
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className={styles.cityTileShare}>覆盖 {sharePct}%</span>
                </div>

                <div className={styles.cityTileMain}>
                  <span className={styles.cityTileName}>{bucket.label}</span>
                  <span className={`${styles.cityTileCount} tabular-nums`}>
                    {bucket.count}
                  </span>
                </div>

                <span className={styles.cityTileBarTrack} aria-hidden="true">
                  <span
                    className={styles.cityTileBarFill}
                    style={{ width: `${relPct}%` }}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <dl className={styles.specFooterGrid}>
        <div className={styles.specFooterCell}>
          <dt>覆盖城市 / 地区</dt>
          <dd className="mono">
            {buckets.filter((b) => !b.is_missing).length} 个
          </dd>
        </div>
        <div className={styles.specFooterCell}>
          <dt>最密集地区</dt>
          <dd>{buckets.find((b) => !b.is_missing)?.label ?? "—"}</dd>
        </div>
        <div className={styles.specFooterCell}>
          <dt>未提供地区</dt>
          <dd className="mono">
            {buckets.find((b) => b.is_missing)?.count ?? 0} 条
          </dd>
        </div>
      </dl>
    </div>
  );
}

/* ============================================================================
   3. JOB TYPE LENS — Precision SVG Donut Ring + Synchronized Spec Index
   ============================================================================ */
function JobTypeDonutChart({
  buckets,
  activeValue,
  onSelect,
}: {
  buckets: DistributionBucket[];
  activeValue: string | null;
  onSelect: (value: string, label: string) => void;
}) {
  const [hoveredVal, setHoveredVal] = useState<string | null>(null);
  const total = useMemo(
    () => Math.max(1, buckets.reduce((sum, b) => sum + b.count, 0)),
    [buckets]
  );

  const radius = 84;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    const gap = buckets.length > 1 ? 3 : 0;
    return buckets.reduce<
      {
        bucket: DistributionBucket;
        val: string;
        idx: number;
        dashLen: number;
        startOffset: number;
        pct: number;
        color: string;
      }[]
    >((acc, bucket, idx) => {
      const val = bucket.filter_value ?? bucket.label;
      const frac = bucket.count / total;
      const rawLen = frac * circumference;
      const dashLen = Math.max(2, rawLen - gap);
      const prev = acc[acc.length - 1];
      const startOffset = prev ? prev.startOffset + (prev.bucket.count / total) * circumference : 0;
      acc.push({
        bucket,
        val,
        idx,
        dashLen,
        startOffset,
        pct: Math.round(frac * 100),
        color: bucket.is_missing
          ? "url(#donut-missing-hatch)"
          : DONUT_PALETTE[idx % DONUT_PALETTE.length],
      });
      return acc;
    }, []);
  }, [buckets, total, circumference]);

  const focusedSeg =
    segments.find((s) => s.val === (hoveredVal ?? activeValue)) ?? null;

  return (
    <div className={styles.visualBody}>
      <div className={styles.visualHead}>
        <div>
          <h2 className={styles.visualTitle}>源站职位类别结构</h2>
          <p className={styles.visualHint}>
            依据南开就业网原始职位分类汇总；悬停环段预览占比，点击锁定并在右侧列出岗位。
          </p>
        </div>
        <span className={styles.visualTag}>TAXONOMY // RING</span>
      </div>

      <div className={styles.donutCard}>
        <BlueprintCorners />
        <div className={styles.donutStage}>
          <svg
            viewBox="0 0 240 240"
            className={styles.donutSvg}
            role="img"
            aria-label="源站职位类别占比环形图"
          >
            <defs>
              <pattern
                id="donut-missing-hatch"
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="6" height="6" fill="#ecece3" />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="6"
                  stroke="#282828"
                  strokeWidth="1.2"
                  strokeOpacity="0.35"
                />
              </pattern>
            </defs>

            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke="#e5e5dc"
              strokeWidth="24"
            />

            <g transform="rotate(-90 120 120)">
              {segments.map((seg) => {
                const isActive = activeValue === seg.val;
                const isHovered = hoveredVal === seg.val;
                const isDimmed =
                  (hoveredVal !== null && !isHovered) ||
                  (hoveredVal === null && Boolean(activeValue) && !isActive);

                return (
                  <circle
                    key={seg.val}
                    cx="120"
                    cy="120"
                    r={radius}
                    fill="none"
                    stroke={isActive || isHovered ? "#FA3600" : seg.color}
                    strokeWidth={isActive || isHovered ? 29 : 24}
                    strokeDasharray={`${seg.dashLen} ${circumference}`}
                    strokeDashoffset={-seg.startOffset}
                    opacity={isDimmed ? 0.24 : 1}
                    style={{
                      cursor: "pointer",
                      transition:
                        "stroke-width 180ms ease, opacity 160ms ease, stroke 160ms ease",
                    }}
                    onMouseEnter={() => setHoveredVal(seg.val)}
                    onMouseLeave={() => setHoveredVal(null)}
                    onClick={() => onSelect(seg.val, seg.bucket.label)}
                  />
                );
              })}
            </g>

            {/* Inner blueprint hairline ring */}
            <circle
              cx="120"
              cy="120"
              r="60"
              fill="none"
              stroke="#b3b3af"
              strokeDasharray="2 3"
              strokeWidth="1"
            />
          </svg>

          <div className={styles.donutCenter}>
            <span className={`${styles.donutCenterNum} tabular-nums`}>
              {focusedSeg ? focusedSeg.bucket.count : total}
            </span>
            <span className={styles.donutCenterLabel}>
              {focusedSeg ? focusedSeg.bucket.label : "全部类别"}
            </span>
            <span className={styles.donutCenterPct}>
              {focusedSeg ? `占比 ${focusedSeg.pct}%` : `${buckets.length} 项分类`}
            </span>
          </div>
        </div>

        <div className={styles.donutIndexList}>
          {segments.map((seg) => {
            const isActive = activeValue === seg.val;
            const isHovered = hoveredVal === seg.val;
            const isDimmed = Boolean(activeValue && !isActive && !isHovered);
            return (
              <button
                key={seg.val}
                type="button"
                className={styles.donutIndexRow}
                data-active={isActive}
                data-hovered={isHovered}
                data-dimmed={isDimmed}
                onMouseEnter={() => setHoveredVal(seg.val)}
                onMouseLeave={() => setHoveredVal(null)}
                onClick={() => onSelect(seg.val, seg.bucket.label)}
              >
                <span className={styles.donutRowNo}>
                  {String(seg.idx + 1).padStart(2, "0")}
                </span>
                <span
                  className={styles.donutSwatch}
                  style={{
                    background:
                      isActive || isHovered
                        ? "var(--accent)"
                        : seg.bucket.is_missing
                          ? "#e4e4da"
                          : DONUT_PALETTE[seg.idx % DONUT_PALETTE.length],
                  }}
                />
                <span className={styles.donutRowLabel}>{seg.bucket.label}</span>
                <span className={styles.donutRowPct}>{seg.pct}%</span>
                <span className={styles.donutRowCount}>{seg.bucket.count}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   4. MONTHLY LENS — Full-Canvas Temporal Combo Chart (Columns + Hatch Trend)
   ============================================================================ */
function MonthlyTimelineChart({
  data,
  scope,
  activeValue,
  onSelect,
}: {
  data: MonthlyBucket[];
  scope: StatsResponse["scope"];
  activeValue: string | null;
  onSelect: (value: string, label: string) => void;
}) {
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const width = 620;
  const height = 276;
  const padL = 42;
  const padR = 32;
  const padT = 34;
  const padB = 44;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxY = Math.max(1, ...data.map((d) => d.count));

  const points = data.map((d, i) => {
    const slotW = innerW / Math.max(1, data.length);
    const x =
      data.length === 1
        ? padL + innerW / 2
        : padL + slotW * i + slotW / 2;
    const y = padT + innerH - (d.count / maxY) * innerH;
    const barW = Math.min(54, Math.max(22, slotW * 0.42));
    return { ...d, x, y, barW, barH: Math.max(6, padT + innerH - y) };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(" ");
  const area =
    points.length > 1
      ? `${points[0].x},${padT + innerH} ${polyline} ${points[points.length - 1].x},${padT + innerH}`
      : "";

  const datedTotal = data.reduce((sum, item) => sum + item.count, 0);
  const undatedCount = Math.max(0, scope.total_recruitments - datedTotal);

  return (
    <div className={styles.visualBody}>
      <div className={styles.visualHead}>
        <div>
          <h2 className={styles.visualTitle}>样本发布月份节奏</h2>
          <p className={styles.visualHint}>
            按源站有效发布日期归月统计；点击任意月份柱体，右侧即刻列出当月发布的招聘公告。
          </p>
        </div>
        <span className={styles.visualTag}>TIMELINE // MONTHLY</span>
      </div>

      <div className={styles.timelineCard}>
        <BlueprintCorners />
        {data.length === 0 ? (
          <p className={styles.emptyHint}>暂无有效发布日期样本。</p>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className={styles.timelineSvg}
            role="img"
            aria-label="已采集样本的发布月份分布组合图"
          >
            <defs>
              <pattern
                id="timeline-hatch-45"
                width="7"
                height="7"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="7"
                  stroke="#282828"
                  strokeWidth="1"
                  strokeOpacity="0.16"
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
                    strokeOpacity={ratio === 0 ? "0.95" : "0.5"}
                    strokeDasharray={ratio === 0 ? undefined : "3 3"}
                  />
                  <text
                    x={padL - 10}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                    fill="rgba(40, 40, 40, 0.52)"
                  >
                    {label}
                  </text>
                </g>
              );
            })}

            {area ? <polygon points={area} fill="url(#timeline-hatch-45)" /> : null}

            {points.map((pt) => {
              const isActive = activeValue === pt.month;
              const isHovered = hoveredMonth === pt.month;
              const isDimmed = Boolean(activeValue && !isActive && !isHovered);
              const highlight = isActive || isHovered;
              return (
                <g
                  key={pt.month}
                  onMouseEnter={() => setHoveredMonth(pt.month)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  onClick={() => onSelect(pt.month, `${pt.month} 月发布`)}
                  style={{ cursor: "pointer" }}
                  opacity={isDimmed ? 0.34 : 1}
                >
                  {highlight ? (
                    <line
                      x1={pt.x}
                      y1={padT - 8}
                      x2={pt.x}
                      y2={padT + innerH}
                      stroke="#FA3600"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                  ) : null}
                  <rect
                    x={pt.x - pt.barW / 2}
                    y={pt.y}
                    width={pt.barW}
                    height={pt.barH}
                    fill={highlight ? "rgba(250, 54, 0, 0.16)" : "rgba(40, 40, 40, 0.08)"}
                    stroke={highlight ? "#FA3600" : "#282828"}
                    strokeWidth={highlight ? "1.6" : "1.1"}
                  />
                </g>
              );
            })}

            {points.length > 1 ? (
              <polyline
                points={polyline}
                fill="none"
                stroke="#282828"
                strokeWidth="1.8"
                pointerEvents="none"
              />
            ) : null}

            {points.map((pt) => {
              const isActive = activeValue === pt.month;
              const isHovered = hoveredMonth === pt.month;
              const highlight = isActive || isHovered;
              return (
                <g
                  key={`pt-${pt.month}`}
                  pointerEvents="none"
                >
                  <rect
                    x={pt.x - (highlight ? 5 : 3.5)}
                    y={pt.y - (highlight ? 5 : 3.5)}
                    width={highlight ? 10 : 7}
                    height={highlight ? 10 : 7}
                    fill={highlight ? "#FA3600" : "#F4F4ED"}
                    stroke={highlight ? "#FA3600" : "#282828"}
                    strokeWidth="1.6"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 12}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                    fill={highlight ? "#FA3600" : "#282828"}
                  >
                    {pt.count} 条
                  </text>
                  <text
                    x={pt.x}
                    y={height - 14}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight={highlight ? "600" : "500"}
                    fontFamily="var(--font-mono)"
                    fill={highlight ? "#FA3600" : "rgba(40, 40, 40, 0.72)"}
                  >
                    {pt.month}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      <dl className={styles.specFooterGrid}>
        <div className={styles.specFooterCell}>
          <dt>最早发布</dt>
          <dd className="mono">{scope.earliest_published_date ?? "—"}</dd>
        </div>
        <div className={styles.specFooterCell}>
          <dt>最新发布</dt>
          <dd className="mono">{scope.latest_published_date ?? "—"}</dd>
        </div>
        <div className={styles.specFooterCell}>
          <dt>无有效日期</dt>
          <dd className="mono">{undatedCount} 条</dd>
        </div>
      </dl>
    </div>
  );
}

/* ============================================================================
   5. EMPLOYER LENS — Ranked Employer Board + Compact Nature/Industry Ribbons
   ============================================================================ */
function CompactProportionRibbon({
  label,
  buckets,
}: {
  label: string;
  buckets: DistributionBucket[];
}) {
  const total = Math.max(1, buckets.reduce((sum, b) => sum + b.count, 0));
  if (buckets.length === 0) return null;

  return (
    <div className={styles.miniRibbonBlock}>
      <div className={styles.miniRibbonHead}>
        <span className={styles.miniRibbonLabel}>{label}</span>
        <span className="mono" style={{ fontSize: 11, color: "var(--ink-4)" }}>
          {total} 家已采企业
        </span>
      </div>
      <div className={styles.ribbonTrack}>
        {buckets.map((bucket, idx) => {
          const toneClass = bucket.is_missing
            ? styles.toneMissing
            : RIBBON_TONE_CLASSES[idx % RIBBON_TONE_CLASSES.length];
          return (
            <div
              key={bucket.label}
              className={`${styles.ribbonSegmentStatic} ${toneClass}`}
              style={{ flexGrow: bucket.count }}
              title={`${bucket.label}：${bucket.count} 家`}
            />
          );
        })}
      </div>
      <div className={styles.miniRibbonLegend}>
        {buckets.map((bucket, idx) => {
          const pct = Math.round((bucket.count / total) * 100);
          const toneClass = bucket.is_missing
            ? styles.toneMissing
            : RIBBON_TONE_CLASSES[idx % RIBBON_TONE_CLASSES.length];
          return (
            <span key={bucket.label} className={styles.miniLegendItem}>
              <span className={`${styles.legendSwatch} ${toneClass}`} />
              <span>{bucket.label}</span>
              <span className="mono" style={{ color: "var(--ink-4)" }}>
                {bucket.count} ({pct}%)
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function EmployerFocusPanel({
  stats,
  activeValue,
  onSelect,
  onOpenDossier,
}: {
  stats: StatsResponse;
  activeValue: string | null;
  onSelect: (value: string, label: string) => void;
  onOpenDossier: (companyId: string) => void;
}) {
  const maxJobs = Math.max(1, ...stats.top_companies.map((c) => c.job_count));

  return (
    <div className={styles.visualBody}>
      <div className={styles.visualHead}>
        <div>
          <h2 className={styles.visualTitle}>活跃发布单位与企业构成</h2>
          <p className={styles.visualHint}>
            按企业编号统计在库去重记录数；点选单位可在右侧直看该单位岗位，或点右侧按钮查阅企业档案。
          </p>
        </div>
        <span className={styles.visualTag}>EMPLOYERS // RANK</span>
      </div>

      <div className={styles.employerListWrap}>
        <BlueprintCorners />
        <div className={styles.employerList}>
          {stats.top_companies.map((item: TopCompanyBucket, idx: number) => {
            const val = item.is_unlinked ? "__UNLINKED__" : item.company_id ?? "";
            const isActive = activeValue === val;
            const isDimmed = Boolean(activeValue && !isActive);
            const barPct = Math.max(10, Math.round((item.job_count / maxJobs) * 100));

            return (
              <div
                key={item.company_id ?? `unlinked-${idx}`}
                className={styles.employerRow}
                data-active={isActive}
                data-dimmed={isDimmed}
              >
                <button
                  type="button"
                  className={styles.employerMainBtn}
                  onClick={() => onSelect(val, item.company_name)}
                >
                  <span className={styles.employerNo}>
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className={styles.employerInfo}>
                    <div className={styles.employerName}>{item.company_name}</div>
                    <div className={styles.employerMeta}>
                      {item.is_unlinked
                        ? "源站未绑定企业主页"
                        : item.profile_available
                          ? [item.nature_raw, item.industry_raw]
                              .filter(Boolean)
                              .join(" · ")
                          : "暂无企业主页资料"}
                    </div>
                  </div>
                  <div className={styles.employerMeter}>
                    <span className={styles.employerMeterTrack}>
                      <span
                        className={styles.employerMeterFill}
                        style={{ width: `${barPct}%` }}
                      />
                    </span>
                    <span className={styles.employerCount}>{item.job_count}</span>
                  </div>
                </button>

                {item.company_id ? (
                  <button
                    type="button"
                    className={styles.dossierChipBtn}
                    onClick={() => onOpenDossier(item.company_id!)}
                    title={`查看 ${item.company_name} 企业档案`}
                  >
                    档案
                  </button>
                ) : (
                  <span className={styles.dossierChipMuted}>—</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className={styles.employerRibbons}>
        <CompactProportionRibbon
          label="单位性质构成"
          buckets={stats.company_nature_distribution}
        />
        <CompactProportionRibbon
          label="所属行业构成"
          buckets={stats.company_industry_distribution}
        />
        {stats.scope.companies_without_profile > 0 ? (
          <div className={styles.coverageNote}>
            另有 <strong className="mono">{stats.scope.companies_without_profile}</strong> 家单位未采集主页资料，未计入以上两项企业构成。
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ============================================================================
   MAIN WORKSPACE — Single-Focus Visual Canvas + Zero-Jump Live Jobs Panel
   ============================================================================ */
export function InsightsWorkspace() {
  const browserState = useBrowserState();

  const [lens, setLens] = useState<InsightLens>("salary");
  const [selection, setSelection] = useState<FocalSelection | null>(null);

  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [allJobs, setAllJobs] = useState<RecruitmentListItem[]>([]);
  const [remoteFilteredJobs, setRemoteFilteredJobs] = useState<{
    key: string;
    items: RecruitmentListItem[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Slide-over Company Dossier Sheet
  const [companySheetId, setCompanySheetId] = useState<string | null>(null);
  const [companyDossier, setCompanyDossier] = useState<CompanyDossierResponse | null>(
    null
  );
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);

  // Slide-over Job Detail Quick Reader Sheet
  const [jobSheetId, setJobSheetId] = useState<string | null>(null);
  const [jobDetailCache, setJobDetailCache] = useState<
    Record<string, RecruitmentDetail>
  >({});

  // Load baseline stats & jobs once — visual cards never shrink or jump on click!
  useEffect(() => {
    let cancelled = false;

    Promise.all([fetchStatsSlice(""), fetchJobsFeed("page=1&pageSize=50")])
      .then(([statsRes, jobsRes]) => {
        if (cancelled) return;
        setStats(statsRes.data);
        setAllJobs(jobsRes.data.items);
        setErrorMsg(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : "统计加载失败");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!companySheetId) return;
    let cancelled = false;
    fetchCompanyDossier(companySheetId)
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

  useEffect(() => {
    if (!jobSheetId || jobDetailCache[jobSheetId]) return;
    let cancelled = false;
    fetchJobDetail(jobSheetId)
      .then((payload) => {
        if (cancelled) return;
        setJobDetailCache((prev) => ({ ...prev, [jobSheetId]: payload.data }));
      })
      .catch(() => {
        // Handled cleanly in sheet fallback
      });
    return () => {
      cancelled = true;
    };
  }, [jobSheetId, jobDetailCache]);

  const handleLensChange = (nextLens: InsightLens) => {
    setLens(nextLens);
    setSelection(null);
  };

  const handleToggleSelection = (value: string, label: string) => {
    setSelection((prev) =>
      prev && prev.lens === lens && prev.value === value
        ? null
        : { lens, value, label }
    );
  };

  const remoteFilterQuery = useMemo(() => {
    if (!selection || !stats) return null;
    if (stats.scope.total_recruitments <= allJobs.length) return null;
    if (selection.lens === "monthly") return null;
    const qs = new URLSearchParams();
    if (selection.lens === "salary") qs.set("salaryRaw", selection.value);
    else if (selection.lens === "location") qs.set("location", selection.value);
    else if (selection.lens === "jobType") qs.set("jobType", selection.value);
    else if (selection.lens === "employer") qs.set("companyId", selection.value);
    qs.set("page", "1");
    qs.set("pageSize", "50");
    return qs.toString();
  }, [selection, stats, allJobs.length]);

  useEffect(() => {
    if (!remoteFilterQuery) return;
    let cancelled = false;
    fetchJobsFeed(remoteFilterQuery)
      .then((res) => {
        if (!cancelled) {
          setRemoteFilteredJobs({ key: remoteFilterQuery, items: res.data.items });
        }
      })
      .catch(() => {
        // Retain local fallback preview on transient error
      });
    return () => {
      cancelled = true;
    };
  }, [remoteFilterQuery]);

  // Instant, zero-flicker filtering of the right-hand companion job list
  const matchedJobs = useMemo(() => {
    if (!selection) return allJobs;
    if (remoteFilterQuery && remoteFilteredJobs?.key === remoteFilterQuery) {
      return remoteFilteredJobs.items;
    }

    return allJobs.filter((job) => {
      switch (selection.lens) {
        case "salary": {
          const clean = job.salary_raw?.replace(/\s+/g, " ").trim() || "__MISSING__";
          return clean === selection.value;
        }
        case "location": {
          if (selection.value === "__MISSING__") return job.locations.length === 0;
          return job.locations.includes(selection.value);
        }
        case "jobType": {
          if (selection.value === "__MISSING__") return !job.job_type_raw;
          return job.job_type_raw === selection.value;
        }
        case "monthly": {
          return Boolean(
            job.published_date && job.published_date.startsWith(selection.value)
          );
        }
        case "employer": {
          if (selection.value === "__UNLINKED__") return !job.company_id;
          return job.company_id === selection.value;
        }
      }
    });
  }, [allJobs, selection, remoteFilterQuery, remoteFilteredJobs]);

  const drillHref = useMemo(() => {
    if (!selection) return "/jobs";
    const qs = new URLSearchParams();
    if (selection.lens === "salary") qs.set("salaryRaw", selection.value);
    else if (selection.lens === "location") qs.set("location", selection.value);
    else if (selection.lens === "jobType") qs.set("jobType", selection.value);
    else if (selection.lens === "employer") qs.set("companyId", selection.value);
    const str = qs.toString();
    return str ? `/jobs?${str}` : "/jobs";
  }, [selection]);

  const shortlistSet = useMemo(
    () => new Set(browserState.shortlist.map((s) => s.source_id)),
    [browserState.shortlist]
  );

  const activeValue = selection?.lens === lens ? selection.value : null;
  const dossierLoading = Boolean(companySheetId && loadedCompanyId !== companySheetId);
  const activeJobDetail = jobSheetId ? jobDetailCache[jobSheetId] ?? null : null;

  return (
    <div className={styles.page}>
      {/* Compact Top Control Bar: 5-Lens Switcher + Inline Scope Telemetry */}
      <section className={styles.controlBar} aria-label="行情维度切换">
        <PillTabs<InsightLens>
          ariaLabel="选择洞察维度"
          value={lens}
          onChange={handleLensChange}
          options={[
            { value: "salary", label: "薪资分布" },
            { value: "location", label: "工作地区" },
            { value: "jobType", label: "职位类别" },
            { value: "monthly", label: "发布节奏" },
            { value: "employer", label: "企业画像" },
          ]}
        />

        {stats ? (
          <dl className={styles.inlineTelemetry}>
            <div className={styles.telemetryItem}>
              <dt>在库岗位</dt>
              <dd className="mono">{stats.scope.total_recruitments}</dd>
            </div>
            <div className={styles.telemetryItem}>
              <dt>发布单位</dt>
              <dd className="mono">{stats.scope.distinct_companies}</dd>
            </div>
            <div className={styles.telemetryItem}>
              <dt>已采档案</dt>
              <dd className="mono">{stats.scope.companies_with_profile}</dd>
            </div>
            <div className={styles.telemetryItem}>
              <dt>样本周期</dt>
              <dd className="mono">
                {formatWindowSpan(
                  stats.scope.earliest_published_date,
                  stats.scope.latest_published_date
                )}
              </dd>
            </div>
          </dl>
        ) : null}
      </section>

      {loading ? (
        <div className={styles.stateBox}>
          <BlueprintCorners />
          <p className={styles.emptyHint}>正在载入行情洞察样本…</p>
        </div>
      ) : errorMsg || !stats ? (
        <div className={styles.stateBox}>
          <BlueprintCorners />
          <p className={styles.emptyHint}>{errorMsg ?? "暂无统计数据"}</p>
        </div>
      ) : (
        <div className={styles.workspaceSplit}>
          {/* Left: Single-Focus Visualization Canvas (Rock-Steady, Zero Jump) */}
          <section className={styles.visualColumn} aria-label="单维度可视化主画布">
            {lens === "salary" ? (
              <SalaryColumnChart
                buckets={stats.salary_distribution}
                totalJobs={stats.scope.total_recruitments}
                activeValue={activeValue}
                onSelect={handleToggleSelection}
              />
            ) : lens === "location" ? (
              <LocationMatrixChart
                buckets={stats.location_distribution}
                totalJobs={stats.scope.total_recruitments}
                activeValue={activeValue}
                onSelect={handleToggleSelection}
              />
            ) : lens === "jobType" ? (
              <JobTypeDonutChart
                buckets={stats.job_type_distribution}
                activeValue={activeValue}
                onSelect={handleToggleSelection}
              />
            ) : lens === "monthly" ? (
              <MonthlyTimelineChart
                data={stats.monthly_published}
                scope={stats.scope}
                activeValue={activeValue}
                onSelect={handleToggleSelection}
              />
            ) : (
              <EmployerFocusPanel
                stats={stats}
                activeValue={activeValue}
                onSelect={handleToggleSelection}
                onOpenDossier={(id) => setCompanySheetId(id)}
              />
            )}
          </section>

          {/* Right: Live Matched Jobs Companion Pane */}
          <aside className={styles.matchColumn} aria-label="右侧实时匹配岗位">
            <div className={styles.matchHeader}>
              <div className={styles.matchHeaderLeft}>
                {selection ? (
                  <>
                    <span className={styles.selectionChip}>
                      <span>{selection.label}</span>
                      <button
                        type="button"
                        aria-label="清除当前选中项"
                        onClick={() => setSelection(null)}
                      >
                        <CloseIcon size={12} />
                      </button>
                    </span>
                    <span className={styles.matchCount}>
                      匹配 <strong className="mono">{matchedJobs.length}</strong> 条
                    </span>
                  </>
                ) : (
                  <span className={styles.matchAllLabel}>
                    全部样本 · <strong className="mono">{matchedJobs.length}</strong> 条
                  </span>
                )}
              </div>

              <div className={styles.matchHeaderRight}>
                {selection?.lens === "employer" &&
                selection.value !== "__UNLINKED__" ? (
                  <button
                    type="button"
                    className={styles.ghostSmallBtn}
                    onClick={() => setCompanySheetId(selection.value)}
                  >
                    <BuildingIcon size={12} />
                    <span>档案</span>
                  </button>
                ) : null}

                <AppLink href={drillHref} className={styles.drillLinkBtn}>
                  <span>去校招推送</span>
                  <ChevronRightIcon size={13} />
                </AppLink>
              </div>
            </div>

            <div className={styles.matchList}>
              {matchedJobs.length === 0 ? (
                <div className={styles.matchEmpty}>
                  <p>当前条件下暂无匹配岗位。</p>
                  <button
                    type="button"
                    className={styles.ghostBtn}
                    onClick={() => setSelection(null)}
                  >
                    显示全部样本
                  </button>
                </div>
              ) : (
                matchedJobs.map((job, idx) => {
                  const salary = formatSalaryRaw(job.salary_raw);
                  const isSaved = shortlistSet.has(job.source_id);
                  const locs =
                    job.locations.length > 0
                      ? job.locations.slice(0, 2).join("/") +
                        (job.locations.length > 2
                          ? ` +${job.locations.length - 2}`
                          : "")
                      : "地区未提供";

                  return (
                    <div
                      key={job.source_id}
                      className={styles.matchJobCard}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        markJobRead(job);
                        setJobSheetId(job.source_id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          markJobRead(job);
                          setJobSheetId(job.source_id);
                        }
                      }}
                    >
                      <span className={styles.matchJobSeq}>
                        {String(idx + 1).padStart(2, "0")}
                      </span>

                      <div className={styles.matchJobMain}>
                        <div className={styles.matchJobTop}>
                          <h3 className={styles.matchJobTitle}>
                            {job.title ?? "未命名招聘记录"}
                          </h3>
                          <span
                            className={styles.matchJobSalary}
                            data-missing={salary.isMissing}
                          >
                            {salary.text}
                          </span>
                        </div>

                        <div className={styles.matchJobMeta}>
                          <div className={styles.matchJobFacts}>
                            {job.company_id ? (
                              <button
                                type="button"
                                className={styles.matchCompanyBtn}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCompanySheetId(job.company_id);
                                }}
                              >
                                {job.company_name ?? `企业 #${job.company_id}`}
                              </button>
                            ) : (
                              <span>{job.company_name ?? "未关联企业"}</span>
                            )}
                            <span className={styles.factSep}>·</span>
                            <span>{locs}</span>
                            <span className={styles.factSep}>·</span>
                            <span>
                              {job.education.length > 0
                                ? job.education.join("/")
                                : "学历未提供"}
                            </span>
                            {job.published_date ? (
                              <>
                                <span className={styles.factSep}>·</span>
                                <span className="mono">{job.published_date}</span>
                              </>
                            ) : null}
                          </div>

                          <button
                            type="button"
                            className={styles.matchBookmarkBtn}
                            data-saved={isSaved}
                            aria-label={isSaved ? "移出待投" : "加入待投"}
                            title={isSaved ? "移出待投" : "加入待投"}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleShortlist(job);
                            }}
                          >
                            <BookmarkIcon size={13} filled={isSaved} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Company Dossier Slide-Over Sheet */}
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
          <p className={styles.emptyHint}>加载企业档案中…</p>
        ) : companyDossier ? (
          <CompanyDossierBody dossier={companyDossier} showFullPageLink />
        ) : (
          <p className={styles.emptyHint}>未找到该企业记录。</p>
        )}
      </Sheet>

      {/* Quick Job Detail Slide-Over Sheet */}
      <Sheet
        open={Boolean(jobSheetId)}
        onClose={() => setJobSheetId(null)}
        kicker={jobSheetId ? `RECORD #${jobSheetId}` : undefined}
        title={activeJobDetail?.title ?? "岗位详情"}
      >
        {activeJobDetail ? (
          <JobDetailBody job={activeJobDetail} showExpandLink />
        ) : (
          <p className={styles.emptyHint}>正在载入岗位详情…</p>
        )}
      </Sheet>
    </div>
  );
}
