"use client";

import { AppLink } from "@/components/navigation/AppLink";
import { BlueprintCorners } from "@/components/ui/BlueprintCorners";
import { AlertIcon, ChevronRightIcon, ExternalLinkIcon } from "@/components/ui/Icons";
import { formatSalaryRaw, formatTimestamp } from "@/lib/contracts/formatters";
import type { CompanyDossierResponse } from "@/lib/contracts/types";
import styles from "./insights.module.css";

interface CompanyDossierBodyProps {
  dossier: CompanyDossierResponse;
  showFullPageLink?: boolean;
}

export function CompanyDossierBody({
  dossier,
  showFullPageLink = false,
}: CompanyDossierBodyProps) {
  const profile = dossier.profile;
  const addressLooksLikeUrl = Boolean(
    profile?.quality_flags.includes("address_looks_like_url")
  );

  return (
    <div className={styles.dossierWrap}>
      <div>
        <h2 className={styles.dossierTitle}>
          {dossier.company_name ?? `企业 #${dossier.company_id}`}
        </h2>
        <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8 }}>
          {dossier.company_url ? (
            <a
              href={dossier.company_url}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.primaryLinkBtn}
            >
              <span>访问源站主页</span>
              <ExternalLinkIcon size={13} />
            </a>
          ) : null}
          <AppLink
            href={`/jobs?companyId=${encodeURIComponent(dossier.company_id)}`}
            className={styles.ghostBtn}
          >
            筛选全部岗位
          </AppLink>
          {showFullPageLink ? (
            <AppLink
              href={`/companies/${dossier.company_id}`}
              className={styles.ghostBtn}
            >
              独立页查看
            </AppLink>
          ) : null}
        </div>
      </div>

      {!dossier.profile_available || !profile ? (
        <div className={styles.urlWarnCallout}>
          尚未采集该单位主页资料，下方展示在库已收录招聘记录。
        </div>
      ) : (
        <>
          <div className={styles.dossierMatrixWrap}>
            <BlueprintCorners />
            <dl className={styles.dossierMatrix}>
              <div className={styles.dossierCell}>
                <dt className={styles.dossierLabel}>单位性质</dt>
                <dd className={styles.dossierVal}>{profile.nature_raw ?? "未提供"}</dd>
              </div>
              <div className={styles.dossierCell}>
                <dt className={styles.dossierLabel}>所属行业</dt>
                <dd className={styles.dossierVal}>{profile.industry_raw ?? "未提供"}</dd>
              </div>
              <div className={styles.dossierCell}>
                <dt className={styles.dossierLabel}>单位规模</dt>
                <dd className={styles.dossierVal}>{profile.size_raw ?? "未提供"}</dd>
              </div>
              <div className={styles.dossierCell}>
                <dt className={styles.dossierLabel}>采集时间</dt>
                <dd className={`${styles.dossierVal} mono`}>
                  {formatTimestamp(profile.collected_at)}
                </dd>
              </div>
            </dl>
          </div>

          <div className={styles.addressBox}>
            <div className={styles.dossierLabel}>地址栏原文</div>
            <div className={styles.dossierVal}>{profile.address_raw ?? "未提供"}</div>
            {addressLooksLikeUrl ? (
              <div className={styles.urlWarnCallout} style={{ marginTop: 10 }}>
                <AlertIcon
                  size={13}
                  style={{ display: "inline", marginRight: 6, color: "var(--accent)" }}
                />
                地址栏原文为网址，待核验（不作为地理地址统计）。
              </div>
            ) : null}
          </div>
        </>
      )}

      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            paddingBottom: 8,
            borderBottom: "1px solid var(--line)",
            marginBottom: 10,
          }}
        >
          <strong style={{ fontFamily: "var(--font-display)", fontSize: 15 }}>
            在库岗位目录
          </strong>
          <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-4)" }}>
            {String(dossier.jobs.length).padStart(2, "0")} RECORDS
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {dossier.jobs.map((job) => {
            const salary = formatSalaryRaw(job.salary_raw);
            return (
              <AppLink
                key={job.source_id}
                href={`/jobs/${job.source_id}`}
                className={styles.dossierJobCard}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: 14.5,
                      fontWeight: 600,
                      color: "var(--ink)",
                    }}
                  >
                    {job.title ?? "未命名招聘记录"}
                  </div>
                  <div
                    style={{
                      marginTop: 5,
                      fontSize: 12,
                      color: "var(--ink-3)",
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 10,
                    }}
                  >
                    <span
                      className="mono"
                      style={{
                        color: salary.isMissing ? "var(--ink-4)" : "var(--accent)",
                        fontWeight: 600,
                      }}
                    >
                      {salary.text}
                    </span>
                    <span>{job.locations.join(" / ") || "地区未提供"}</span>
                    <span>{job.education.join(" / ") || "学历未提供"}</span>
                    <span className="mono">{job.published_date ?? "—"}</span>
                  </div>
                </div>
                <ChevronRightIcon size={16} style={{ flexShrink: 0, color: "var(--ink-4)" }} />
              </AppLink>
            );
          })}
        </div>
      </div>
    </div>
  );
}
