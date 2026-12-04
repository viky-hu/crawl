import { AppLink } from "@/components/navigation/AppLink";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@/components/ui/Icons";
import { CompanyDossierBody } from "@/features/insights/CompanyDossierBody";
import styles from "@/features/insights/insights.module.css";
import { getCompanyDossier, loadDataStore } from "@/lib/server/data-source";

export async function generateStaticParams() {
  const store = await loadDataStore();
  const ids = new Set<string>();
  for (const company of store.companies) {
    if (company.company_id) ids.add(company.company_id);
  }
  for (const job of store.recruitments) {
    if (job.company_id) ids.add(job.company_id);
  }
  return Array.from(ids).map((id) => ({ id }));
}

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getCompanyDossier(id);

  if (!result.data) {
    notFound();
  }

  return (
    <div className={styles.standalonePage}>
      <div className={styles.standaloneBar}>
        <AppLink href="/insights" className={styles.backLink}>
          <ArrowLeftIcon size={14} />
          <span>返回行情洞察</span>
        </AppLink>
        <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-4)" }}>
          EMPLOYER #{result.data.company_id}
        </span>
      </div>
      <div className={styles.standaloneBody}>
        <CompanyDossierBody dossier={result.data} />
      </div>
    </div>
  );
}
