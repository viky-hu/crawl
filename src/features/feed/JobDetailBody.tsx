"use client";

import { useState } from "react";
import { AppLink } from "@/components/navigation/AppLink";
import { BlueprintCorners } from "@/components/ui/BlueprintCorners";
import { Collapse } from "@/components/ui/Collapse";
import {
  AlertIcon,
  BookmarkIcon,
  BuildingIcon,
  ChevronDownIcon,
  ClockIcon,
  ExpandIcon,
  ExternalLinkIcon,
} from "@/components/ui/Icons";
import {
  toggleShortlist,
  useBrowserState,
} from "@/lib/client/browser-state";
import {
  describeQualityFlag,
  formatHeadcount,
  formatSalaryRaw,
  formatTimestamp,
} from "@/lib/contracts/formatters";
import type { RecruitmentDetail } from "@/lib/contracts/types";
import styles from "./feed.module.css";

interface JobDetailBodyProps {
  job: RecruitmentDetail;
  showExpandLink?: boolean;
}

export function JobDetailBody({
  job,
  showExpandLink = false,
}: JobDetailBodyProps) {
  const browserState = useBrowserState();
  const [showProvenance, setShowProvenance] = useState(false);
  const [showRawBody, setShowRawBody] = useState(false);

  const isSaved = browserState.shortlist.some(
    (entry) => entry.source_id === job.source_id
  );
  const salary = formatSalaryRaw(job.salary_raw);
  const headcount = formatHeadcount(
    job.headcount_raw,
    job.headcount_value,
    job.headcount_kind
  );

  const hasStructuredSections = Boolean(
    job.responsibilities_raw || job.requirements_raw || job.benefits_raw
  );

  const textSections: { title: string; body: string }[] = [];
  if (job.professional_requirements_raw) {
    textSections.push({ title: "专业要求", body: job.professional_requirements_raw });
  }
  if (job.description_raw) {
    textSections.push({ title: "职位简介", body: job.description_raw });
  }
  if (hasStructuredSections) {
    if (job.responsibilities_raw) {
      textSections.push({ title: "岗位职责", body: job.responsibilities_raw });
    }
    if (job.requirements_raw) {
      textSections.push({ title: "任职要求", body: job.requirements_raw });
    }
    if (job.benefits_raw) {
      textSections.push({ title: "福利待遇", body: job.benefits_raw });
    }
  } else {
    textSections.push({ title: "招聘正文", body: job.body_raw ?? "暂无正文" });
  }

  return (
    <article className={styles.detailWrap}>
      <div>
        <div className={styles.detailTopMeta}>
          <div className={styles.detailTagGroup}>
            {job.job_type_raw ? (
              <span className={styles.detailMetaTag}>{job.job_type_raw}</span>
            ) : null}
            {job.status_raw ? (
              <span className={styles.detailStatusTag}>{job.status_raw}</span>
            ) : null}
          </div>
          <span className={styles.detailRecordCode}>NO.{job.source_id}</span>
        </div>

        <h1 className={styles.detailTitle}>
          {job.title ?? "未命名招聘记录"}
        </h1>

        <div className={styles.detailCompanyBar}>
          {job.company_id ? (
            <AppLink
              href={`/companies/${job.company_id}`}
              className={styles.detailCompanyLink}
            >
              <BuildingIcon size={14} />
              <span>{job.company_name ?? `企业 #${job.company_id}`}</span>
            </AppLink>
          ) : (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <BuildingIcon size={14} />
              <span>{job.company_name ?? "未关联企业"}</span>
            </span>
          )}
          {job.company_profile ? (
            <span className={styles.companyProfileSummary}>
              {[
                job.company_profile.nature_raw,
                job.company_profile.industry_raw,
                job.company_profile.size_raw,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          ) : job.company_id ? (
            <span className={styles.companyProfileSummary}>暂无企业资料</span>
          ) : null}
        </div>
      </div>

      <div className={styles.actionRow}>
        {job.detail_url ? (
          <a
            href={job.detail_url}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.primaryAction}
          >
            <span>前往源站原文</span>
            <ExternalLinkIcon size={14} />
          </a>
        ) : null}
        <button
          type="button"
          className={styles.secondaryAction}
          data-active={isSaved}
          onClick={() => toggleShortlist(job)}
        >
          <BookmarkIcon size={14} filled={isSaved} />
          <span>{isSaved ? "已加入待投" : "加入待投"}</span>
        </button>
        {showExpandLink ? (
          <AppLink href={`/jobs/${job.source_id}`} className={styles.secondaryAction}>
            <ExpandIcon size={14} />
            <span>独立页精读</span>
          </AppLink>
        ) : null}
      </div>

      <div className={styles.factMatrixWrap}>
        <BlueprintCorners />
        <dl className={styles.factMatrix}>
          <div className={styles.factCell}>
            <dt className={styles.factLabel}>薪资原文</dt>
            <dd
              className={`${styles.factValue} mono ${
                !salary.isMissing ? styles.factValueAccent : ""
              }`}
            >
              {salary.text}
            </dd>
          </div>
          <div className={styles.factCell}>
            <dt className={styles.factLabel}>工作地区</dt>
            <dd className={styles.factValue}>
              {job.locations.length > 0 ? job.locations.join(" / ") : "未提供"}
            </dd>
          </div>
          <div className={styles.factCell}>
            <dt className={styles.factLabel}>学历要求</dt>
            <dd className={styles.factValue}>
              {job.education.length > 0 ? job.education.join(" / ") : "未提供"}
            </dd>
          </div>
          <div className={styles.factCell}>
            <dt className={styles.factLabel}>招聘人数</dt>
            <dd className={`${styles.factValue} mono`}>{headcount.text}</dd>
            {headcount.note ? (
              <span className={styles.factSub}>{headcount.note}</span>
            ) : null}
          </div>
        </dl>
      </div>

      <div className={styles.timeStrip}>
        <span className={styles.timeItem}>
          <ClockIcon size={13} />
          <span>源站发布</span>
          <strong className="mono">
            {job.published_date ?? job.published_at_raw ?? "未提供"}
          </strong>
        </span>
        <span className={styles.timeItem}>
          <span>本系统采集</span>
          <strong className="mono">{formatTimestamp(job.collected_at)}</strong>
        </span>
        {job.deadline_raw ? (
          <span className={styles.timeItem}>
            <span>截止</span>
            <strong className="mono">{job.deadline_raw}</strong>
          </span>
        ) : null}
        {job.major_category_raw ? (
          <span className={styles.timeItem}>
            <span>专业门类</span>
            <strong>{job.major_category_raw}</strong>
          </span>
        ) : null}
      </div>

      {job.quality_flags.length > 0 ? (
        <div className={styles.flagCallout}>
          {job.quality_flags.map((flag) => {
            const info = describeQualityFlag(flag);
            return (
              <div
                key={flag}
                style={{ display: "flex", alignItems: "center", gap: 6 }}
              >
                <AlertIcon size={14} style={{ color: "var(--accent)", flexShrink: 0 }} />
                <span>
                  <strong>{info.label}</strong>：{info.detail}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      {textSections.map((section, idx) => (
        <section key={section.title} className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>
            <span className={styles.sectionNum}>
              {String(idx + 1).padStart(2, "0")}
            </span>
            <span>{section.title}</span>
          </h2>
          <p className={styles.prose}>{section.body}</p>
        </section>
      ))}

      {hasStructuredSections && job.body_raw ? (
        <div className={styles.provenanceBox}>
          <button
            type="button"
            className={styles.provenanceToggle}
            aria-expanded={showRawBody}
            onClick={() => setShowRawBody((v) => !v)}
          >
            <span>查看完整招聘原文</span>
            <ChevronDownIcon
              size={15}
              style={{
                transform: showRawBody ? "rotate(180deg)" : "none",
                transition: "transform 160ms",
              }}
            />
          </button>
          <Collapse open={showRawBody}>
            <div
              style={{
                padding: "12px 14px 16px",
                borderTop: "1px dashed var(--line-soft)",
              }}
            >
              <p className={styles.prose}>{job.body_raw}</p>
            </div>
          </Collapse>
        </div>
      ) : null}

      <div className={styles.provenanceBox}>
        <button
          type="button"
          className={styles.provenanceToggle}
          aria-expanded={showProvenance}
          onClick={() => setShowProvenance((v) => !v)}
        >
          <span>采集溯源凭证 // PROVENANCE</span>
          <ChevronDownIcon
            size={15}
            style={{
              transform: showProvenance ? "rotate(180deg)" : "none",
              transition: "transform 160ms",
            }}
          />
        </button>
        <Collapse open={showProvenance}>
          <dl className={styles.provenanceGrid}>
            <div className={styles.provenanceItem}>
              <dt>源站 ID</dt>
              <dd className="mono">{job.source_id}</dd>
            </div>
            <div className={styles.provenanceItem}>
              <dt>请求编号</dt>
              <dd className="mono">{job.request_no ?? "—"}</dd>
            </div>
            <div className={styles.provenanceItem}>
              <dt>本地快照</dt>
              <dd className="mono">{job.snapshot ?? "—"}</dd>
            </div>
            <div className={styles.provenanceItem}>
              <dt>响应哈希</dt>
              <dd className="mono">
                {job.response_sha256 ? `${job.response_sha256.slice(0, 16)}…` : "—"}
              </dd>
            </div>
          </dl>
        </Collapse>
      </div>
    </article>
  );
}
