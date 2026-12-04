"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BlueprintCorners } from "@/components/ui/BlueprintCorners";
import {
  AlertIcon,
  CheckIcon,
  RefreshIcon,
  ShieldIcon,
} from "@/components/ui/Icons";
import { PillTabs } from "@/components/ui/PillTabs";
import {
  describeQualityFlag,
  formatTimestamp,
} from "@/lib/contracts/formatters";
import type {
  ApiSuccessEnvelope,
  CrawlRunState,
  CrawlStatusResponse,
  PipelineSamplesResponse,
} from "@/lib/contracts/types";
import styles from "./pipeline.module.css";

const STATE_LABELS: Record<CrawlRunState, string> = {
  idle: "空闲",
  running: "运行中",
  completed_bounded_sample: "已完成",
  completed_offline_replay: "回放完成",
  stopped: "已停止",
  failed: "失败",
};

type SampleFilter = "all" | "flagged" | "missing_company" | "clean";

export function PipelineWorkspace() {
  const [status, setStatus] = useState<CrawlStatusResponse | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | undefined>();
  const [mode, setMode] = useState<"offline" | "online">("offline");
  const [maxPages, setMaxPages] = useState(1);
  const [maxJobs, setMaxJobs] = useState(2);
  const [includeCompanies, setIncludeCompanies] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const [sampleFilter, setSampleFilter] = useState<SampleFilter>("all");
  const [samples, setSamples] = useState<PipelineSamplesResponse | null>(null);
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/crawl/status");
      const json = (await res.json()) as ApiSuccessEnvelope<CrawlStatusResponse>;
      if (res.ok && json.data) {
        setStatus(json.data);
        setStatusNotice(json.meta.notice);
      }
    } catch {
      // Retain last known snapshot
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/crawl/status")
      .then(async (res) => {
        const json = (await res.json()) as ApiSuccessEnvelope<CrawlStatusResponse>;
        if (!cancelled && res.ok && json.data) {
          setStatus(json.data);
          setStatusNotice(json.meta.notice);
        }
      })
      .catch(() => {
        // Ignore transient initial status error
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (status?.state !== "running") return;
    const timer = window.setInterval(() => {
      void fetchStatus();
    }, 1500);
    return () => window.clearInterval(timer);
  }, [status?.state, fetchStatus]);

  useEffect(() => {
    let cancelled = false;
    const qs = sampleFilter === "all" ? "" : `?filter=${sampleFilter}`;
    fetch(`/api/pipeline/samples${qs}`)
      .then((res) => res.json())
      .then((json: ApiSuccessEnvelope<PipelineSamplesResponse>) => {
        if (cancelled || !json.data) return;
        setSamples(json.data);
        if (json.data.items.length > 0) {
          setSelectedSampleId((prev) =>
            prev && json.data.items.some((i) => i.source_id === prev)
              ? prev
              : json.data.items[0].source_id
          );
        } else {
          setSelectedSampleId(null);
        }
      })
      .catch(() => {
        // Ignore transient sample load failure
      });
    return () => {
      cancelled = true;
    };
  }, [sampleFilter]);

  const handleStart = async () => {
    setSubmitting(true);
    setRunError(null);
    try {
      const res = await fetch("/api/crawl/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          maxPages,
          maxJobs,
          includeCompanies,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setRunError(json?.error?.message ?? "无法启动任务");
      } else if (json.data) {
        setStatus(json.data as CrawlStatusResponse);
      }
    } catch {
      setRunError("请求失败，请稍后重试。");
    } finally {
      setSubmitting(false);
    }
  };

  const isRunning = status?.state === "running";
  const activeStep = status?.active_step ?? 0;
  const budgetPct = status
    ? Math.min(100, Math.round((status.budget.used / Math.max(1, status.budget.limit)) * 100))
    : 0;

  const steps = [
    {
      num: "01",
      name: "robots 与预算核验",
      metric: status ? `${status.budget.used}/${status.budget.limit}` : "—",
    },
    {
      num: "02",
      name: "列表翻页与 ID 去重",
      metric: status
        ? `${status.progress.list_pages} 页 · ${status.progress.unique_list_records} 条`
        : "—",
    },
    {
      num: "03",
      name: "详情抓取与正文提取",
      metric: status ? `${status.progress.jobs_fetched} 条` : "—",
    },
    {
      num: "04",
      name: "企业资料关联",
      metric: status ? `${status.progress.companies_fetched} 家` : "—",
    },
    {
      num: "05",
      name: "清洗并写入 SQLite",
      metric: status?.result
        ? `新增 ${status.result.added_jobs} · 更新 ${status.result.updated_jobs}`
        : "等待",
    },
  ];

  const selectedSample =
    samples?.items.find((item) => item.source_id === selectedSampleId) ?? null;

  return (
    <div className={styles.page}>
      {statusNotice ? <div className={styles.noticeBanner}>{statusNotice}</div> : null}

      <header className={styles.header}>
        <div>
          <span className="kicker">03 // CRAWL & PREPROCESSING PIPELINE</span>
          <h1 className={styles.title}>采集工坊</h1>
          <p className={styles.sub}>
            触发有界合规采集或本地离线回放，实时核对累计请求预算、五步流水线与原始字段清洗对照。
          </p>
        </div>

        {status ? (
          <div className={styles.statusBadge} data-state={status.state}>
            <span className={styles.statusDot} />
            <span>{STATE_LABELS[status.state]}</span>
          </div>
        ) : null}
      </header>

      {status ? (
        <div className={styles.guardWrap}>
          <BlueprintCorners showTicks />
          <dl className={styles.guardGrid}>
            <div className={styles.guardCell}>
              <dt className={styles.guardLabel}>累计请求预算</dt>
              <dd style={{ margin: 0, display: "flex", alignItems: "baseline", gap: 8 }}>
                <strong className="mono" style={{ fontSize: 24, fontWeight: 500 }}>
                  {status.budget.used} / {status.budget.limit}
                </strong>
                <span style={{ fontSize: 12, color: "var(--ink-3)" }}>
                  余 {status.budget.remaining} 次
                </span>
              </dd>
              <div className={styles.budgetTrack}>
                <div
                  className={styles.budgetFill}
                  data-high={budgetPct >= 75}
                  style={{ width: `${budgetPct}%` }}
                />
              </div>
            </div>

            <div className={styles.guardCell}>
              <dt className={styles.guardLabel}>合规限频护栏</dt>
              <dd style={{ margin: "4px 0 0", fontSize: 13.5, fontWeight: 600 }}>
                <ShieldIcon
                  size={14}
                  style={{ display: "inline", marginRight: 5, color: "var(--ink)" }}
                />
                串行 · ≥ {status.rules.min_interval_seconds}s
              </dd>
            </div>

            <div className={styles.guardCell}>
              <dt className={styles.guardLabel}>最近采集尝试</dt>
              <dd className="mono" style={{ margin: "4px 0 0", fontSize: 14, fontWeight: 600 }}>
                {formatTimestamp(status.last_attempt_at)}
              </dd>
            </div>

            <div className={styles.guardCell}>
              <dt className={styles.guardLabel}>最近成功入库</dt>
              <dd className="mono" style={{ margin: "4px 0 0", fontSize: 14, fontWeight: 600 }}>
                {formatTimestamp(status.last_success_at)}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}

      <div className={styles.mainSplit}>
        <section className={styles.panelCard} data-accent="true">
          <h2 className={styles.panelTitle}>发起有界任务</h2>

          <div className={styles.controlGrid}>
            <div>
              <label htmlFor="crawl-mode" className={styles.fieldLabel}>
                执行模式
              </label>
              <select
                id="crawl-mode"
                className={styles.selectInput}
                value={mode}
                disabled={isRunning}
                onChange={(e) => setMode(e.target.value as "offline" | "online")}
              >
                <option value="offline">离线快照回放</option>
                <option value="online">在线限量采集</option>
              </select>
            </div>

            <div>
              <label htmlFor="max-pages" className={styles.fieldLabel}>
                列表页数
              </label>
              <input
                id="max-pages"
                type="number"
                min={1}
                max={5}
                className={styles.numberInput}
                value={maxPages}
                disabled={isRunning}
                onChange={(e) => setMaxPages(Number(e.target.value) || 1)}
              />
            </div>

            <div>
              <label htmlFor="max-jobs" className={styles.fieldLabel}>
                详情条数
              </label>
              <input
                id="max-jobs"
                type="number"
                min={1}
                max={15}
                className={styles.numberInput}
                value={maxJobs}
                disabled={isRunning}
                onChange={(e) => setMaxJobs(Number(e.target.value) || 1)}
              />
            </div>

            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={includeCompanies}
                disabled={isRunning}
                onChange={(e) => setIncludeCompanies(e.target.checked)}
              />
              <span>同步采集企业资料</span>
            </label>
          </div>

          <div className={styles.runBtnRow}>
            <button
              type="button"
              className={styles.runBtn}
              disabled={isRunning || submitting}
              onClick={() => void handleStart()}
            >
              <RefreshIcon size={14} />
              <span>
                {isRunning
                  ? "任务运行中…"
                  : mode === "offline"
                    ? "开始离线回放"
                    : "开始在线采集"}
              </span>
            </button>
            {runError ? <span className={styles.errInline}>{runError}</span> : null}
          </div>

          <div className={styles.stepList}>
            {steps.map((step, index) => {
              const stepIdx = index + 1;
              let stepStatus: "pending" | "active" | "done" = "pending";
              if (isRunning) {
                if (stepIdx < activeStep) stepStatus = "done";
                else if (stepIdx === activeStep) stepStatus = "active";
              } else if (
                status?.state === "completed_bounded_sample" ||
                status?.state === "completed_offline_replay"
              ) {
                stepStatus = "done";
              }

              return (
                <div
                  key={step.num}
                  className={styles.stepRow}
                  data-status={stepStatus}
                >
                  <span className={styles.stepNum}>
                    {stepStatus === "done" ? <CheckIcon size={14} /> : step.num}
                  </span>
                  <div className={styles.stepName}>{step.name}</div>
                  <span className={styles.stepCount}>{step.metric}</span>
                </div>
              );
            })}
          </div>

          {status?.result ? (
            <div className={styles.receiptBox}>
              <div>
                <strong>上次执行回执</strong> ·{" "}
                <span className="mono">
                  新增 {status.result.added_jobs} / 更新 {status.result.updated_jobs} / 无变化{" "}
                  {status.result.unchanged_jobs}
                </span>
              </div>
              <div style={{ color: "var(--ink-3)" }}>
                {status.result.stop_reason ?? "正常结束"}
              </div>
              <div style={{ display: "flex", gap: 16, marginTop: 2 }}>
                <Link href="/jobs" className={styles.receiptLink}>
                  前往校招推送 →
                </Link>
                <Link href="/insights" className={styles.receiptLink}>
                  前往行情洞察 →
                </Link>
              </div>
            </div>
          ) : null}
        </section>

        <section className={styles.logCard} aria-label="运行日志">
          <BlueprintCorners />
          <div className={styles.logHeader}>
            <span>RUN LOG // 实时执行日志</span>
            <span className={styles.logStateTag} data-running={isRunning}>
              {isRunning ? "RUNNING" : "IDLE"}
            </span>
          </div>
          <div className={styles.logBody}>
            {(status?.logs ?? ["暂无运行日志"]).map((line, i) => (
              <div key={`${i}-${line.slice(0, 12)}`} className={styles.logLine}>
                <span className={styles.logIndex}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span>{line}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className={styles.qaSection} aria-label="清洗对照">
        <div className={styles.qaHeader}>
          <h2 className={styles.panelTitle}>预处理清洗对照质检台</h2>

          <PillTabs<SampleFilter>
            ariaLabel="筛选样本"
            value={sampleFilter}
            onChange={setSampleFilter}
            options={[
              { value: "all", label: "全部", count: samples?.total_in_db },
              {
                value: "flagged",
                label: "含异常标记",
                count: samples?.flagged_count,
              },
              {
                value: "missing_company",
                label: "无企业资料",
                count: samples?.missing_company_profile_count,
              },
              { value: "clean", label: "完整" },
            ]}
          />
        </div>

        <div className={styles.qaSplit}>
          <div className={styles.sampleList}>
            {(samples?.items ?? []).map((item) => {
              const hasAnyFlag =
                item.quality_flags.length > 0 || item.company_address_flag;
              return (
                <button
                  key={item.source_id}
                  type="button"
                  className={styles.sampleBtn}
                  data-selected={item.source_id === selectedSampleId}
                  onClick={() => setSelectedSampleId(item.source_id)}
                >
                  <span className={styles.sampleTitle}>
                    {item.title ?? "未命名招聘记录"}
                  </span>
                  <span className={styles.sampleMeta}>
                    <span className="mono">#{item.source_id}</span>
                    {hasAnyFlag ? (
                      <span className={styles.flagBadge}>
                        <AlertIcon size={10} style={{ display: "inline", marginRight: 3 }} />
                        待核验
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedSample ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <table className={styles.diffTable}>
                <thead>
                  <tr>
                    <th style={{ width: "20%" }}>字段</th>
                    <th style={{ width: "38%" }}>源站原文</th>
                    <th>规范入库结果</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>地区</td>
                    <td className="mono">{selectedSample.raw_preview.locations_raw ?? "—"}</td>
                    <td className="mono">
                      {JSON.stringify(selectedSample.normalized_preview.locations)}
                    </td>
                  </tr>
                  <tr>
                    <td>学历</td>
                    <td className="mono">{selectedSample.raw_preview.education_raw ?? "—"}</td>
                    <td className="mono">
                      {JSON.stringify(selectedSample.normalized_preview.education)}
                    </td>
                  </tr>
                  <tr>
                    <td>人数</td>
                    <td className="mono">{selectedSample.raw_preview.headcount_raw ?? "—"}</td>
                    <td className="mono">
                      {selectedSample.normalized_preview.headcount_kind}
                      {selectedSample.normalized_preview.headcount_value !== null
                        ? ` (${selectedSample.normalized_preview.headcount_value})`
                        : ""}
                    </td>
                  </tr>
                  <tr>
                    <td>发布日期</td>
                    <td className="mono">
                      {selectedSample.raw_preview.published_at_raw ?? "—"}
                    </td>
                    <td className="mono">
                      {selectedSample.normalized_preview.published_date ?? "—"}
                    </td>
                  </tr>
                  <tr>
                    <td>薪资</td>
                    <td className="mono">{selectedSample.raw_preview.salary_raw ?? "—"}</td>
                    <td>保留原文</td>
                  </tr>
                  <tr>
                    <td>企业地址</td>
                    <td className="mono">
                      {selectedSample.raw_preview.company_address_raw ??
                        (selectedSample.has_company_profile ? "—" : "未采集")}
                    </td>
                    <td>
                      {selectedSample.company_address_flag
                        ? "标记为网址，待核验"
                        : selectedSample.has_company_profile
                          ? "保留原文"
                          : "—"}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div
                style={{
                  fontSize: 12,
                  color: "var(--ink-3)",
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 14,
                }}
              >
                <span>
                  质量标记：
                  <strong style={{ color: "var(--ink)" }}>
                    {[
                      ...selectedSample.normalized_preview.quality_flags,
                      ...selectedSample.normalized_preview.company_quality_flags,
                    ]
                      .map((f) => describeQualityFlag(f).label)
                      .join(" / ") || "无"}
                  </strong>
                </span>
                <span className="mono">
                  req #{selectedSample.provenance.request_no ?? "—"}
                </span>
                <span className="mono">
                  {selectedSample.provenance.snapshot ?? "—"}
                </span>
              </div>
            </div>
          ) : (
            <p style={{ fontSize: 13, color: "var(--ink-3)" }}>暂无记录。</p>
          )}
        </div>
      </section>
    </div>
  );
}
