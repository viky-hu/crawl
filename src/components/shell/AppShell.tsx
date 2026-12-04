"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
  type SVGProps,
} from "react";
import { AppLink } from "@/components/navigation/AppLink";
import {
  IS_STATIC_EXPORT,
  useNavigationContext,
} from "@/components/navigation/navigation-context";
import { StaticRouteOutlet } from "@/components/navigation/StaticRouteOutlet";
import {
  BookmarkIcon,
  FeedIcon,
  InsightsIcon,
  PanelToggleIcon,
  PipelineIcon,
} from "@/components/ui/Icons";
import {
  KairosBrandMark,
  KairosWordmark,
} from "@/features/heron/KairosBrandMark";
import { useBrowserState } from "@/lib/client/browser-state";
import styles from "./app-shell.module.css";

gsap.registerPlugin(useGSAP);

const SIDEBAR_STORAGE_KEY = "crawl.sidebar.collapsed.v1";

const sidebarListeners = new Set<() => void>();

function subscribeSidebarCollapsed(callback: () => void) {
  sidebarListeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SIDEBAR_STORAGE_KEY) callback();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    sidebarListeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getSidebarCollapsedServerSnapshot(): boolean {
  return false;
}

function writeSidebarCollapsed(next: boolean) {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage write errors
    }
  }
  sidebarListeners.forEach((listener) => listener());
}

type NavIconComponent = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

interface NavEntry {
  href: string;
  key: string;
  code: string;
  label: string;
  shortLabel: string;
  icon: NavIconComponent;
  match: (pathname: string) => boolean;
}

/**
 * Primary left-rail navigation in intuitive student workflow order:
 * 01 校招推送 -> 02 行情洞察 -> 03 待投清单 -> 04 采集工坊
 */
const NAV_ITEMS: NavEntry[] = [
  {
    href: "/jobs",
    key: "jobs",
    code: "01",
    label: "校招推送",
    shortLabel: "推送",
    icon: FeedIcon,
    match: (p) => p === "/jobs" || p.startsWith("/jobs/"),
  },
  {
    href: "/insights",
    key: "insights",
    code: "02",
    label: "行情洞察",
    shortLabel: "洞察",
    icon: InsightsIcon,
    match: (p) => p.startsWith("/insights") || p.startsWith("/companies/"),
  },
  {
    href: "/shortlist",
    key: "shortlist",
    code: "03",
    label: "待投清单",
    shortLabel: "待投",
    icon: BookmarkIcon,
    match: (p) => p.startsWith("/shortlist"),
  },
  {
    href: "/pipeline",
    key: "pipeline",
    code: "04",
    label: "采集工坊",
    shortLabel: "工坊",
    icon: PipelineIcon,
    match: (p) => p.startsWith("/pipeline"),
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
  const nav = useNavigationContext();

  // In static export mode (e.g. vnext SPA fallback), wait 1 tick for client location sync
  // so SSR HTML from `/` hydrates identically on any deep path without React #418 errors.
  if (IS_STATIC_EXPORT && !nav.ready) {
    return (
      <div className={`${styles.shellRoot} paper-grain`}>
        <div className={styles.frameShell} />
      </div>
    );
  }

  const pathname = nav.pathname;
  const content = IS_STATIC_EXPORT ? (
    <StaticRouteOutlet pathname={pathname} />
  ) : (
    children
  );

  // Entrance portal `/` (and legacy `/heron`) renders its own full choreography frame
  if (pathname === "/" || pathname.startsWith("/heron")) {
    return <>{content}</>;
  }

  return <HeronWorkspaceShell pathname={pathname}>{content}</HeronWorkspaceShell>;
}

function HeronWorkspaceShell({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  const nav = useNavigationContext();
  const browserState = useBrowserState();

  const shellScopeRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const sidebarRuleRef = useRef<HTMLSpanElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const collapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    getSidebarCollapsedSnapshot,
    getSidebarCollapsedServerSnapshot
  );

  const toggleCollapsed = () => {
    writeSidebarCollapsed(!collapsed);
  };

  // Both `/jobs` and `/insights` use locked independent dual-column scrolling on desktop
  const isLockedSplitRoute = pathname === "/jobs" || pathname === "/insights";
  const topSectionKey =
    NAV_ITEMS.find((item) => item.match(pathname))?.key ?? pathname;
  const activeNav = NAV_ITEMS.find((item) => item.match(pathname));
  const shortlistCount = browserState.shortlist.length;

  // Orchestrate entrance-to-workspace transition (left rail draws in after top-right hero nav exits)
  useGSAP(
    () => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const hint = nav.consumeTransitionHint();
      const sidebar = sidebarRef.current;
      const rule = sidebarRuleRef.current;
      const stage = stageRef.current;

      if (reduced) return;

      if (hint === "from-entrance") {
        const tl = gsap.timeline({ defaults: { overwrite: "auto" } });

        if (sidebar) {
          tl.fromTo(
            sidebar,
            { x: -26, autoAlpha: 0 },
            {
              x: 0,
              autoAlpha: 1,
              duration: 0.36,
              ease: "power3.out",
              clearProps: "transform,opacity",
            },
            0
          );
        }

        if (rule) {
          tl.fromTo(
            rule,
            { scaleY: 0, transformOrigin: "top center" },
            {
              scaleY: 1,
              duration: 0.38,
              ease: "power2.out",
              clearProps: "transform",
            },
            0.04
          );
        }

        tl.fromTo(
          "[data-sidebar-item]",
          { x: -12, autoAlpha: 0 },
          {
            x: 0,
            autoAlpha: 1,
            duration: 0.28,
            stagger: 0.045,
            ease: "power2.out",
            clearProps: "transform,opacity",
          },
          0.08
        );

        if (stage) {
          tl.fromTo(
            stage,
            { x: 16, autoAlpha: 0 },
            {
              x: 0,
              autoAlpha: 1,
              duration: 0.34,
              ease: "power3.out",
              clearProps: "transform,opacity",
            },
            0.06
          );
        }
      }
    },
    { scope: shellScopeRef, dependencies: [] }
  );

  // Crisp subtle settle when switching between workspace sections
  const prevSectionRef = useRef<string>(topSectionKey);
  useGSAP(
    () => {
      if (prevSectionRef.current === topSectionKey) return;
      prevSectionRef.current = topSectionKey;

      const stage = stageRef.current;
      if (!stage) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.fromTo(
        stage,
        { autoAlpha: 0.72, y: 5 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.2,
          ease: "power2.out",
          clearProps: "transform,opacity",
        }
      );
    },
    { scope: shellScopeRef, dependencies: [topSectionKey] }
  );

  useEffect(() => {
    if (scrollerRef.current && !isLockedSplitRoute) {
      scrollerRef.current.scrollTop = 0;
    }
  }, [pathname, isLockedSplitRoute]);

  return (
    <div ref={shellScopeRef} className={`${styles.shellRoot} paper-grain`}>
      <div className={styles.frameShell}>
        {/* Mobile Top Brand Header (hidden on desktop) */}
        <header className={styles.mobileHeader} aria-label="顶部品牌栏">
          <AppLink
            href="/"
            className={styles.mobileBrandLink}
            title="返回南开校招入口首页"
          >
            <KairosBrandMark className={styles.logoMark} />
            <KairosWordmark className={styles.brandWordmark} />
          </AppLink>
          {activeNav ? (
            <span className={styles.mobileRouteStamp}>
              <span className={styles.routeStampDot} aria-hidden="true" />
              <span>
                {activeNav.code} · {activeNav.label}
              </span>
            </span>
          ) : null}
        </header>

        <div className={styles.bodySplit}>
          {/* Desktop Left Architectural Navigation Rail */}
          <aside
            ref={sidebarRef}
            className={styles.sidebar}
            data-collapsed={collapsed}
            aria-label="主导航菜单"
          >
            <span
              ref={sidebarRuleRef}
              className={styles.sidebarRightRule}
              aria-hidden="true"
            />

            <div className={styles.sidebarBrandCell}>
              <AppLink
                href="/"
                className={styles.brandLink}
                title="返回南开校招入口首页"
              >
                <KairosBrandMark className={styles.logoMark} />
                {!collapsed ? (
                  <KairosWordmark className={styles.brandWordmark} />
                ) : null}
              </AppLink>
            </div>

            <nav className={styles.sidebarNav} aria-label="功能模块">
              {NAV_ITEMS.map((item) => {
                const active = item.match(pathname);
                const Icon = item.icon;
                const showCount = item.key === "shortlist" && shortlistCount > 0;
                return (
                  <AppLink
                    key={item.href}
                    href={item.href}
                    className={styles.navItem}
                    data-active={active}
                    data-sidebar-item="true"
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? `${item.code} ${item.label}` : undefined}
                  >
                    <span className={styles.navIconWrap}>
                      <Icon size={16} />
                    </span>

                    {!collapsed ? (
                      <>
                        <span className={styles.navTextWrap}>
                          <span className={styles.navCode}>{item.code}</span>
                          <span className={styles.navLabel}>{item.label}</span>
                        </span>

                        {showCount ? (
                          <span className={styles.navCountBadge}>
                            {String(shortlistCount).padStart(2, "0")}
                          </span>
                        ) : active ? (
                          <HeronArrowIcon className={styles.navActiveArrow} />
                        ) : null}
                      </>
                    ) : showCount ? (
                      <span className={styles.navCollapsedBadge}>
                        {shortlistCount > 99 ? "99+" : shortlistCount}
                      </span>
                    ) : null}
                  </AppLink>
                );
              })}
            </nav>

            <div className={styles.sidebarFooter}>
              <button
                type="button"
                className={styles.collapseBtn}
                onClick={toggleCollapsed}
                aria-expanded={!collapsed}
                aria-label={collapsed ? "展开左侧菜单栏" : "收起左侧菜单栏"}
                title={collapsed ? "展开菜单栏" : "收起为图标条"}
              >
                <PanelToggleIcon size={15} />
                {!collapsed ? <span>收起边栏</span> : null}
              </button>
            </div>
          </aside>

          {/* Right Primary Content Stage */}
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
        </div>

        {/* Mobile Bottom 4-Tab Bar (hidden on desktop) */}
        <nav className={styles.mobileBottomBar} aria-label="移动端主导航">
          {NAV_ITEMS.map((item) => {
            const active = item.match(pathname);
            const showCount = item.key === "shortlist" && shortlistCount > 0;
            return (
              <AppLink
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
              </AppLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
