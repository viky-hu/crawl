"use client";

import { useEffect, type ReactNode } from "react";
import { CloseIcon } from "./Icons";
import styles from "./ui.module.css";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  kicker?: string;
  title: string;
  children: ReactNode;
}

export function Sheet({ open, onClose, kicker, title, children }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={styles.sheetBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.sheetPanel}>
        <div className={styles.sheetHeader}>
          <div className={styles.sheetTitleWrap}>
            {kicker ? <div className="kicker">{kicker}</div> : null}
            <h2 className={styles.sheetTitle}>{title}</h2>
          </div>
          <button
            type="button"
            className={styles.sheetClose}
            onClick={onClose}
            aria-label="关闭面板"
          >
            <CloseIcon size={16} />
          </button>
        </div>
        <div className={styles.sheetBody}>{children}</div>
      </div>
    </div>
  );
}
