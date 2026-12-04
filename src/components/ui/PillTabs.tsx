"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import styles from "./ui.module.css";

export interface PillTabOption<T extends string = string> {
  value: T;
  label: string;
  count?: number;
}

interface PillTabsProps<T extends string> {
  options: PillTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}

export function PillTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: PillTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const prevRect = useRef<{ left: number; width: number } | null>(null);

  const syncThumb = (animate: boolean) => {
    const container = containerRef.current;
    const thumb = thumbRef.current;
    const activeBtn = btnRefs.current.get(value);
    if (!container || !thumb || !activeBtn) return;

    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (animate && !reduced && prevRect.current) {
      thumb.animate(
        [
          {
            transform: `translateX(${prevRect.current.left}px)`,
            width: `${prevRect.current.width}px`,
          },
          {
            transform: `translateX(${left}px)`,
            width: `${width}px`,
          },
        ],
        {
          duration: 240,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        }
      );
    }

    thumb.style.transform = `translateX(${left}px)`;
    thumb.style.width = `${width}px`;
    thumb.style.opacity = "1";
    prevRect.current = { left, width };
  };

  useLayoutEffect(() => {
    syncThumb(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, options.length]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => syncThumb(false));
    ro.observe(container);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div
      ref={containerRef}
      className={styles.pillTabs}
      role="tablist"
      aria-label={ariaLabel}
    >
      <div ref={thumbRef} className={styles.pillThumb} aria-hidden="true" />
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              if (el) btnRefs.current.set(opt.value, el);
              else btnRefs.current.delete(opt.value);
            }}
            type="button"
            role="tab"
            aria-selected={active}
            data-active={active}
            className={styles.pillTab}
            onClick={() => onChange(opt.value)}
          >
            <span>{opt.label}</span>
            {typeof opt.count === "number" && (
              <span className={styles.pillCount}>{opt.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
