"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { BlueprintCorners } from "@/components/ui/BlueprintCorners";
import { ExportMenu } from "@/components/ui/ExportMenu";
import { CloseIcon, ExternalLinkIcon, UploadIcon } from "@/components/ui/Icons";
import { PillTabs } from "@/components/ui/PillTabs";
import {
  clearHistory,
  exportBrowserStateJson,
  importBrowserStateJson,
  removeShortlistEntry,
  STAGE_LABELS,
  updateShortlistEntry,
  useBrowserState,
  type ShortlistStage,
} from "@/lib/client/browser-state";
import { formatSalaryRaw, formatTimestamp } from "@/lib/contracts/formatters";
import styles from "./shortlist.module.css";

type StageFilter = "all" | ShortlistStage;

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ShortlistWorkspace() {
  const state = useBrowserState();
  const [stageFilter, setStageFilter] = useState<StageFilter>("all");
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const visible =
    stageFilter === "all"
      ? state.shortlist
      : state.shortlist.filter((item) => item.stage === stageFilter);

  const countByStage = (stage: ShortlistStage) =>
    state.shortlist.filter((item) => item.stage === stage).length;

  const exportMarkdown = () => {
    const lines = [
      "# 待投清单",
      "",
      "| 状态 | 职位 | 单位 | 薪资 | 地区 | 学历 | 备注 | 链接 |",
      "|---|---|---|---|---|---|---|---|",
      ...state.shortlist.map((entry) => {
        const sal = formatSalaryRaw(entry.salary_raw).text;
        return `| ${STAGE_LABELS[entry.stage]} | ${entry.title.replace(/\|/g, "／")} | ${entry.company_name.replace(/\|/g, "／")} | ${sal} | ${entry.locations.join(" / ") || "未提供"} | ${entry.education.join(" / ") || "未提供"} | ${(entry.note || "-").replace(/\|/g, "／")} | ${entry.detail_url ?? "-"} |`;
      }),
    ];
    triggerDownload(
      `shortlist-${new Date().toISOString().slice(0, 10)}.md`,
      lines.join("\n"),
      "text/markdown;charset=utf-8"
    );
    setToast("已导出 Markdown 表格。");
  };

  const exportCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      ["状态", "源站ID", "职位", "单位", "薪资", "地区", "学历", "发布日期", "备注", "链接"],
      ...state.shortlist.map((entry) => [
        STAGE_LABELS[entry.stage],
        entry.source_id,
        entry.title,
        entry.company_name,
        formatSalaryRaw(entry.salary_raw).text,
        entry.locations.join(" / ") || "未提供",
        entry.education.join(" / ") || "未提供",
        entry.published_date ?? "",
        entry.note,
        entry.detail_url ?? "",
      ]),
    ];
    const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
    triggerDownload(
      `shortlist-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      "text/csv;charset=utf-8"
    );
    setToast("已导出 CSV 表格。");
  };

  const exportJson = () => {
    triggerDownload(
      `crawl-backup-${new Date().toISOString().slice(0, 10)}.json`,
      exportBrowserStateJson(),
      "application/json;charset=utf-8"
    );
    setToast("已导出 JSON 本地备份。");
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = importBrowserStateJson(text);
    setToast(res.message);
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className="kicker">02 // LOCAL APPLICATION TRACKER</span>
          <h1 className={styles.title}>待投清单</h1>
          <p className={styles.sub}>
            零登录纯浏览器本地存储，支持投递进度自记、个人备注及 Markdown / CSV / JSON 导入导出。
          </p>
        </div>

        <div className={styles.headerActions}>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: "none" }}
            onChange={(e) => {
              void handleImport(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className={styles.importBtn}
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadIcon size={14} />
            <span>导入备份</span>
          </button>
          <ExportMenu
            label="导出清单"
            disabled={state.shortlist.length === 0}
            options={[
              {
                id: "md",
                label: "Markdown",
                hint: "适合粘贴到笔记与文档",
                onSelect: exportMarkdown,
              },
              {
                id: "csv",
                label: "CSV 表格",
                hint: "Excel 可直接打开编辑",
                onSelect: exportCsv,
              },
              {
                id: "json",
                label: "JSON 备份",
                hint: "跨设备完整恢复",
                onSelect: exportJson,
              },
            ]}
          />
        </div>
      </header>

      {toast ? <div className={styles.toast}>{toast}</div> : null}

      <div className={styles.kpiWrap}>
        <BlueprintCorners showTicks />
        <dl className={styles.kpiStrip}>
          <div className={styles.kpiCell}>
            <dt className={styles.kpiLabel}>全部收藏</dt>
            <dd className={`${styles.kpiVal} tabular-nums`}>{state.shortlist.length}</dd>
          </div>
          <div className={styles.kpiCell}>
            <dt className={styles.kpiLabel}>待评估</dt>
            <dd className={`${styles.kpiVal} tabular-nums`}>
              {countByStage("considering")}
            </dd>
          </div>
          <div className={styles.kpiCell}>
            <dt className={styles.kpiLabel}>已投递</dt>
            <dd className={`${styles.kpiVal} tabular-nums`}>
              {countByStage("applied")}
            </dd>
          </div>
          <div className={styles.kpiCell}>
            <dt className={styles.kpiLabel}>笔试 / 面试</dt>
            <dd className={`${styles.kpiVal} tabular-nums`}>
              {countByStage("interview")}
            </dd>
          </div>
        </dl>
      </div>

      <div className={styles.toolbar}>
        <PillTabs<StageFilter>
          ariaLabel="按状态筛选"
          value={stageFilter}
          onChange={setStageFilter}
          options={[
            { value: "all", label: "全部", count: state.shortlist.length },
            { value: "considering", label: "待评估", count: countByStage("considering") },
            { value: "applied", label: "已投递", count: countByStage("applied") },
            { value: "interview", label: "笔试/面试", count: countByStage("interview") },
            { value: "archived", label: "已结束", count: countByStage("archived") },
          ]}
        />
      </div>

      {visible.length === 0 ? (
        <div className={styles.emptyCard}>
          <BlueprintCorners />
          <strong className={styles.emptyTitle}>
            {state.shortlist.length === 0 ? "还没有收藏岗位" : "该分类下暂无岗位"}
          </strong>
          <span>在校招推送目录中点击书签图标即可加入个人待投清单。</span>
          <Link href="/jobs" className={styles.primaryLink}>
            前往校招推送 →
          </Link>
        </div>
      ) : (
        <div className={styles.list}>
          {visible.map((entry, idx) => {
            const salary = formatSalaryRaw(entry.salary_raw);
            return (
              <div key={entry.source_id} className={styles.row}>
                <span className={styles.rowSeq}>
                  {String(idx + 1).padStart(2, "0")}
                </span>

                <div>
                  <Link href={`/jobs/${entry.source_id}`} className={styles.rowTitle}>
                    {entry.title}
                  </Link>
                  <div className={styles.rowMeta}>
                    <span style={{ color: "var(--ink-2)", fontWeight: 500 }}>
                      {entry.company_name}
                    </span>
                    <span className={styles.salaryChip}>{salary.text}</span>
                    <span>{entry.locations.join(" / ") || "地区未提供"}</span>
                    <span>{entry.education.join(" / ") || "学历未提供"}</span>
                    {entry.deadline_raw ? (
                      <span className="mono">截止 {entry.deadline_raw}</span>
                    ) : null}
                  </div>
                </div>

                <div className={styles.controlsCol}>
                  <select
                    className={styles.stageSelect}
                    aria-label={`${entry.title} 投递状态`}
                    value={entry.stage}
                    onChange={(e) =>
                      updateShortlistEntry(entry.source_id, {
                        stage: e.target.value as ShortlistStage,
                      })
                    }
                  >
                    {(Object.keys(STAGE_LABELS) as ShortlistStage[]).map((stage) => (
                      <option key={stage} value={stage}>
                        {STAGE_LABELS[stage]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className={styles.noteInput}
                    value={entry.note}
                    placeholder="添加个人备注（如内推码 / 截止提醒）…"
                    onChange={(e) =>
                      updateShortlistEntry(entry.source_id, { note: e.target.value })
                    }
                  />
                </div>

                <div className={styles.rowActions}>
                  {entry.detail_url ? (
                    <a
                      href={entry.detail_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.linkBtn}
                    >
                      <span>原文</span>
                      <ExternalLinkIcon size={12} />
                    </a>
                  ) : null}
                  <button
                    type="button"
                    className={`${styles.linkBtn} ${styles.dangerBtn}`}
                    onClick={() => removeShortlistEntry(entry.source_id)}
                  >
                    <CloseIcon size={12} />
                    <span>移除</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <section className={styles.historySection} aria-label="最近浏览">
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>最近浏览足迹</h2>
          {state.history.length > 0 ? (
            <button
              type="button"
              className={styles.linkBtn}
              onClick={() => clearHistory()}
            >
              清空足迹
            </button>
          ) : null}
        </div>

        {state.history.length === 0 ? (
          <p className={styles.sub}>点开浏览过的招聘记录会自动留存在此。</p>
        ) : (
          <div className={styles.historyGrid}>
            {state.history.slice(0, 12).map((item) => (
              <Link
                key={item.source_id}
                href={`/jobs/${item.source_id}`}
                className={styles.historyCard}
              >
                <span className={styles.historyTitle}>{item.title}</span>
                <span className={styles.historyMeta}>
                  <span>{item.company_name}</span>
                  <span className="mono" style={{ color: "var(--accent)", fontWeight: 600 }}>
                    {formatSalaryRaw(item.salary_raw).text}
                  </span>
                </span>
                <span className={styles.historyMeta}>
                  <span className="mono">{formatTimestamp(item.viewed_at)}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
