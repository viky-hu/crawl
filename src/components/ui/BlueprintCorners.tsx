import styles from "./ui.module.css";

interface BlueprintCornersProps {
  showTicks?: boolean;
}

function CrosshairSvg({ className }: { className: string }) {
  return (
    <svg
      className={className}
      width="9"
      height="9"
      viewBox="0 0 10 10"
      fill="none"
      aria-hidden="true"
    >
      <path d="M5 0V10M0 5H10" stroke="#282828" strokeWidth="1" />
    </svg>
  );
}

/**
 * Restrained architectural `+` corner crosshairs (and optional fine top ruler ticks)
 * carried over from the Heron entrance blueprint perimeter for KPI matrices,
 * mastheads, and empty states.
 */
export function BlueprintCorners({ showTicks = false }: BlueprintCornersProps) {
  return (
    <span className={styles.bpFrame} aria-hidden="true">
      <CrosshairSvg className={`${styles.bpPlus} ${styles.bpTL}`} />
      <CrosshairSvg className={`${styles.bpPlus} ${styles.bpTR}`} />
      <CrosshairSvg className={`${styles.bpPlus} ${styles.bpBL}`} />
      <CrosshairSvg className={`${styles.bpPlus} ${styles.bpBR}`} />
      {showTicks ? <span className={styles.bpTicksTop} /> : null}
    </span>
  );
}
