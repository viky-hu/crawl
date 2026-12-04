"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, DownloadIcon } from "./Icons";
import styles from "./ui.module.css";

export interface ExportOption {
  id: string;
  label: string;
  hint: string;
  onSelect: () => void;
}

interface ExportMenuProps {
  label?: string;
  options: ExportOption[];
  disabled?: boolean;
}

export function ExportMenu({
  label = "导出清单",
  options,
  disabled = false,
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className={styles.menuWrap}>
      <button
        type="button"
        className={styles.menuTrigger}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <DownloadIcon size={14} />
        <span>{label}</span>
        <ChevronDownIcon size={13} />
      </button>
      {open ? (
        <div className={styles.menuPopover} role="menu">
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                setOpen(false);
                opt.onSelect();
              }}
            >
              <span className={styles.menuItemLabel}>{opt.label}</span>
              <span className={styles.menuItemHint}>{opt.hint}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
