import styles from "./heron.module.css";

function CornerCrosshair({ className }: { className: string }) {
  return (
    <svg
      className={className}
      width="10"
      height="10"
      viewBox="0 0 10 10"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M5 0V10M0 5H10" stroke="#282828" strokeWidth="1" />
    </svg>
  );
}

/**
 * Architectural perimeter blueprint frame surrounding the hero artwork stage:
 * 4 corner `+` crosshairs (#282828, 10x10) + fine #D9D9D9 repeating ruler tick marks.
 */
export function BlueprintPerimeter() {
  return (
    <div className={styles.bgBorder} data-heron-perimeter aria-hidden="true">
      <CornerCrosshair className={`${styles.borderPlus} ${styles.plusTL}`} />
      <CornerCrosshair className={`${styles.borderPlus} ${styles.plusTR}`} />
      <CornerCrosshair className={`${styles.borderPlus} ${styles.plusBL}`} />
      <CornerCrosshair className={`${styles.borderPlus} ${styles.plusBR}`} />

      <div className={`${styles.borderTicksH} ${styles.ticksTop}`} />
      <div className={`${styles.borderTicksH} ${styles.ticksBot}`} />
      <div className={`${styles.borderTicksV} ${styles.ticksLeft}`} />
      <div className={`${styles.borderTicksV} ${styles.ticksRight}`} />
    </div>
  );
}
