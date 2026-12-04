import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@/components/ui/Icons";
import { JobDetailBody } from "@/features/feed/JobDetailBody";
import styles from "@/features/feed/feed.module.css";
import { getJobById } from "@/lib/server/data-source";

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getJobById(id);

  if (!result.data) {
    notFound();
  }

  return (
    <div className={styles.standalonePage}>
      <div className={styles.standaloneBar}>
        <Link href="/jobs" className={styles.backLink}>
          <ArrowLeftIcon size={14} />
          <span>返回校招推送</span>
        </Link>
        <span className="mono" style={{ fontSize: 11.5, color: "var(--ink-4)" }}>
          RECORD #{result.data.source_id}
        </span>
      </div>
      <div className={styles.standaloneBody}>
        <JobDetailBody job={result.data} />
      </div>
    </div>
  );
}
