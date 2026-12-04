"use client";

import { Suspense, useEffect, useState } from "react";
import NotFound from "@/app/not-found";
import { ArrowLeftIcon } from "@/components/ui/Icons";
import { FeedWorkspace } from "@/features/feed/FeedWorkspace";
import { JobDetailBody } from "@/features/feed/JobDetailBody";
import feedStyles from "@/features/feed/feed.module.css";
import { HeronEntranceExperience } from "@/features/heron/HeronEntranceExperience";
import { CompanyDossierBody } from "@/features/insights/CompanyDossierBody";
import { InsightsWorkspace } from "@/features/insights/InsightsWorkspace";
import insightsStyles from "@/features/insights/insights.module.css";
import { PipelineWorkspace } from "@/features/pipeline/PipelineWorkspace";
import { ShortlistWorkspace } from "@/features/shortlist/ShortlistWorkspace";
import { fetchCompanyDossier, fetchJobDetail } from "@/lib/client/api-client";
import type {
  CompanyDossierResponse,
  RecruitmentDetail,
} from "@/lib/contracts/types";
import { AppLink } from "./AppLink";

function StaticJobDetailView({ id }: { id: string }) {
  const [job, setJob] = useState<RecruitmentDetail | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchJobDetail(id)
      .then((res) => {
        if (!cancelled) {
          setJob(res.data);
          setLoadedId(id);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setJob(null);
          setLoadedId(id);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loadedId !== id) {
    return (
      <div className="mono" style={{ padding: 28, color: "var(--ink-3)", fontSize: 12.5 }}>
        正在载入岗位详情…
      </div>
    );
  }

  if (!job) {
    return <NotFound />;
  }

  return (
    <div className={feedStyles.standalonePage}>
      <div className={feedStyles.standaloneBar}>
        <AppLink href="/jobs" className={feedStyles.backLink}>
          <ArrowLeftIcon size={14} />
          <span>返回校招推送</span>
        </AppLink>
        <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-4)" }}>
          RECORD #{job.source_id}
        </span>
      </div>
      <div className={feedStyles.standaloneBody}>
        <JobDetailBody job={job} />
      </div>
    </div>
  );
}

function StaticCompanyDetailView({ id }: { id: string }) {
  const [dossier, setDossier] = useState<CompanyDossierResponse | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchCompanyDossier(id)
      .then((res) => {
        if (!cancelled) {
          setDossier(res.data);
          setLoadedId(id);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDossier(null);
          setLoadedId(id);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loadedId !== id) {
    return (
      <div className="mono" style={{ padding: 28, color: "var(--ink-3)", fontSize: 12.5 }}>
        正在载入企业档案…
      </div>
    );
  }

  if (!dossier) {
    return <NotFound />;
  }

  return (
    <div className={insightsStyles.standalonePage}>
      <div className={insightsStyles.standaloneBar}>
        <AppLink href="/insights" className={insightsStyles.backLink}>
          <ArrowLeftIcon size={14} />
          <span>返回行情洞察</span>
        </AppLink>
        <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-4)" }}>
          EMPLOYER #{dossier.company_id}
        </span>
      </div>
      <div className={insightsStyles.standaloneBody}>
        <CompanyDossierBody dossier={dossier} />
      </div>
    </div>
  );
}

export function StaticRouteOutlet({ pathname }: { pathname: string }) {
  if (pathname === "/" || pathname === "/heron") {
    return <HeronEntranceExperience />;
  }

  if (pathname === "/jobs") {
    return (
      <Suspense
        fallback={
          <div className="mono" style={{ padding: 28, color: "var(--ink-3)", fontSize: 12.5 }}>
            正在载入校招推送…
          </div>
        }
      >
        <FeedWorkspace />
      </Suspense>
    );
  }

  if (pathname === "/insights") {
    return <InsightsWorkspace />;
  }

  if (pathname === "/shortlist") {
    return <ShortlistWorkspace />;
  }

  if (pathname === "/pipeline") {
    return <PipelineWorkspace />;
  }

  const jobMatch = /^\/jobs\/([^/]+)$/.exec(pathname);
  if (jobMatch) {
    return <StaticJobDetailView id={decodeURIComponent(jobMatch[1])} />;
  }

  const companyMatch = /^\/companies\/([^/]+)$/.exec(pathname);
  if (companyMatch) {
    return <StaticCompanyDetailView id={decodeURIComponent(companyMatch[1])} />;
  }

  return <NotFound />;
}
