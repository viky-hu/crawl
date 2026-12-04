"use client";

import type { ReactNode } from "react";
import styles from "./ui.module.css";

interface CollapseProps {
  open: boolean;
  children: ReactNode;
}

export function Collapse({ open, children }: CollapseProps) {
  return (
    <div className={styles.collapse} data-open={open} aria-hidden={!open}>
      <div className={styles.collapseInner}>{children}</div>
    </div>
  );
}
