import type { CSSProperties } from "react";

interface BrandMarkProps {
  className?: string;
  style?: CSSProperties;
}

/**
 * Minimalist architectural briefcase emblem clearly signaling campus recruitment,
 * crafted in crisp #282828 geometric linework with a single #FA3600 clasp square.
 */
export function KairosBrandMark({ className, style }: BrandMarkProps) {
  return (
    <svg
      className={className}
      style={style}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Top handle */}
      <path
        d="M11.5 9.5V6.5C11.5 5.95 11.95 5.5 12.5 5.5H19.5C20.05 5.5 20.5 5.95 20.5 6.5V9.5"
        stroke="#282828"
        strokeWidth="1.75"
        strokeLinecap="square"
      />
      {/* Crisp rectangular briefcase shell */}
      <rect
        x="3.5"
        y="9.5"
        width="25"
        height="17"
        rx="1.2"
        stroke="#282828"
        strokeWidth="1.75"
      />
      {/* Upper flap seam */}
      <path
        d="M3.5 16H13.5M18.5 16H28.5"
        stroke="#282828"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
      {/* Signature #FA3600 recruitment clasp square */}
      <rect x="14" y="14" width="4" height="4" fill="#FA3600" />
    </svg>
  );
}

/**
 * Direct Chinese system wordmark matching d:\crawl's primary brand identity.
 */
export function KairosWordmark({ className }: { className?: string }) {
  return (
    <span className={className} aria-label="南开校招">
      南开校招
    </span>
  );
}
