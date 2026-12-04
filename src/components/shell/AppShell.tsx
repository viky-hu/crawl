"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import {
  KairosBrandMark,
  KairosWordmark,
} from "@/features/heron/KairosBrandMark";
import { useBrowserState } from "@/lib/client/browser-state";
import styles from "./app-shell.module.css";

gsap.registerPlugin(useGSAP);

interface NavEntry {
  href: string;
  key: string;
  code: string;
  label: string;
  shortLabel: string;
  match: (pathname: string) => boolean;
}

/**
 * Exact 4-column order aligned with the / entrance page header:
 * 行情洞察 | 待投清单 | 采集工坊 | 校招推送
 */
const NAV_ITEMS: NavEntry[] = [
  {
    href: "/insights",
    key: "insights",
    code: "01",
    label: "行情洞察",
    shortLabel: "洞察",
    match: (p) => p.startsWith("/insights") || p.startsWith("/companies/"),
  },
  {
    href: "/shortlist",
    key: "shortlist",
    code: "02",
    label: "待投清单",
    shortLabel: "待投",
    match: (p) => p.startsWith("/shortlist"),
  },
  {
    href: "/pipeline",
    key: "pipeline",
    code: "03",
    label: "采集工坊",
    shortLabel: "工坊",
    match: (p) => p.startsWith("/pipeline"),
  },
  {
    href: "/jobs",
    key: "jobs",
    code: "04",
    label: "校招推送",
    shortLabel: "推送",
    match: (p) => p === "/jobs" || p.startsWith("/jobs/"),
  },
];

function HeronArrowIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M2.5 8H13.2M9.2 4L13.4 8L9.2 12"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  // Entrance portal `/` (and legacy `/heron` redirect target) renders its own full choreography frame
  if (pathname === "/" || pathname.startsWith("/heron")) {
    return <>{children}</>;
  }

  return <HeronWorkspaceShell pathname={pathname}>{children}</HeronWorkspaceShell>;
}

function HeronWorkspaceShell({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  const browserState = useBrowserState();
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  // `/jobs` uses independent internal dual-column scrolling inside the locked 100dvh outer frame
  const isLockedSplitRoute = pathname === "/jobs";
  const topSectionKey = NAV_ITEMS.find((item) => item.match(pathname))?.key ?? pathname;
  const activeNav = NAV_ITEMS.find((item) => item.match(pathname));
  const shortlistCount = browserState.shortlist.length;

  useGSAP(
    () => {
      const stage = stageRef.current;
      if (!stage) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.fromTo(
        stage,
        { autoAlpha: 0.78 },
        { autoAlpha: 1, duration: 0.2, ease: "power2.out", clearProps: "opacity" }
      );
    },
    { dependencies: [topSectionKey], scope: stageRef }
  );

  useEffect(() => {
    if (scrollerRef.current && !isLockedSplitRoute) {
      scrollerRef.current.scrollTop = 0;
    }
  }, [pathname, isLockedSplitRoute]);

  return (
    <div className={`${styles.shellRoot} paper-grain`}>
      <div className={styles.frameShell}>
        <header className={styles.header} aria-label="主导航">
          <div className={styles.brandCell}>
            <Link
              href="/"
              className={styles.brandLink}
              title="返回南开校招入口首页"
            >
              <KairosBrandMark className={styles.logoMark} />
              <KairosWordmark className={styles.brandWordmark} />
            </Link>

            {activeNav ? (
              <span className={styles.routeStamp}>
                <span className={styles.routeStampDot} aria-hidden="true" />
                <span>
                  {activeNav.code} · {activeNav.label}
                </span>
              </span>
            ) : null}
          </div>

          {NAV_ITEMS.map((item) => {
            const active = item.match(pathname);
            const showCount = item.key === "shortlist" && shortlistCount > 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={styles.navCell}
                data-active={active}
                aria-current={active ? "page" : undefined}
              >
                <span className={styles.navCellTop}>
                  <span className={styles.navCellLabel}>{item.label}</span>
                  {showCount ? (
                    <span className={styles.navCountBadge}>
                      {String(shortlistCount).padStart(2, "0")}
                    </span>
                  ) : null}
                </span>
                {active ? <HeronArrowIcon className={styles.navArrow} /> : null}
              </Link>
            );
          })}
        </header>

        <main
          ref={scrollerRef}
          className={styles.stageViewport}
          data-scroll-mode={isLockedSplitRoute ? "locked" : "scroll"}
          data-p0-scroller="true"
        >
          <div ref={stageRef} className={styles.stageContent}>
            {children}
          </div>
        </main>

        <nav className={styles.mobileBottomBar} aria-label="移动端主导航">
          {NAV_ITEMS.map((item) => {
            const active = item.match(pathname);
            const showCount = item.key === "shortlist" && shortlistCount > 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={styles.mobileTab}
                data-active={active}
                aria-current={active ? "page" : undefined}
              >
                <span className={styles.mobileTabCode}>{item.code}</span>
                <span>{item.shortLabel}</span>
                {showCount ? (
                  <span className={styles.mobileTabBadge}>
                    {String(shortlistCount).padStart(2, "0")}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
