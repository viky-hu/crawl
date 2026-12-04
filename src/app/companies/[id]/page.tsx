import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@/components/ui/Icons";
import { CompanyDossierBody } from "@/features/insights/CompanyDossierBody";
import styles from "@/features/insights/insights.module.css";
import { getCompanyDossier } from "@/lib/server/data-source";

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
        <Link href="/insights" className={styles.backLink}>
          <ArrowLeftIcon size={14} />
          <span>返回行情洞察</span>
        </Link>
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
