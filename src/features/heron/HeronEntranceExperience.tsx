"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { SplitText } from "gsap/SplitText";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { AppLink } from "@/components/navigation/AppLink";
import { useAppRouter } from "@/components/navigation/navigation-context";
import { BlueprintPerimeter } from "./BlueprintPerimeter";
import { CanvasCrosshairOverlay } from "./CanvasCrosshairOverlay";
import { CareerDeskArtwork } from "./CareerDeskArtwork";
import {
  HERO_HEADLINE_LINES,
  HERO_MARQUEE_ITEMS,
  HERON_NAV_ITEMS,
  PRELOADER_BOOT_LOGS,
  PRELOADER_SPEC_TITLE,
  PRELOADER_SPECS,
  PRELOADER_STATEMENT_LINES,
  TIMING,
} from "./heron.config";
import styles from "./heron.module.css";
import { KairosBrandMark, KairosWordmark } from "./KairosBrandMark";
import { splitVisualLinesWithMask } from "./splitVisualLines";

if (typeof window !== "undefined") {
  gsap.registerPlugin(useGSAP, DrawSVGPlugin, SplitText, CustomEase);
}

const ENTRANCE_SEEN_KEY = "crawl.heron.entrance.seen.v1";

function hasSeenEntranceInSession(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(ENTRANCE_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markEntranceSeenInSession() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(ENTRANCE_SEEN_KEY, "1");
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function ArrowRightIcon({ className }: { className?: string }) {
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

function MarqueeGlyph({ type }: { type: "clock" | "compass" | "hex" }) {
  if (type === "clock") {
    return (
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1" />
        <path d="M6 3.2V6L8.2 7.2" stroke="currentColor" strokeWidth="1" />
      </svg>
    );
  }
  if (type === "compass") {
    return (
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1" />
        <path d="M4.2 7.8L5.4 5.4L7.8 4.2L6.6 6.6L4.2 7.8Z" stroke="currentColor" strokeWidth="0.9" />
      </svg>
    );
  }
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <polygon
        points="6,1 10.5,3.5 10.5,8.5 6,11 1.5,8.5 1.5,3.5"
        stroke="currentColor"
        strokeWidth="1"
      />
      <circle cx="6" cy="6" r="1.4" fill="currentColor" />
    </svg>
  );
}

/**
 * Orchestrates the 3-phase Heron AI entrance animation for KAIROS HR:
 *   Phase 1: Architectural CAD wireframe drawing (GSAP DrawSVGPlugin) +
 *            #FA3600 horizontal progress bar 0% -> 100% + bottom spec & boot logs
 *   Phase 2: Center #FA3600 line splits into top/bottom lines sweeping outward
 *            with an 8-point CSS polygon slit opening to reveal the 1:1 aligned
 *            shaded monochrome console, campus ginkgo trees, and pulsing beacons
 *   Phase 3: Staggered reveal of grid dividers, logo, nav, perimeter ruler ticks,
 *            GSAP SplitText masked headline/subtitle, CTA, and infinite marquee
 */
export function HeronEntranceExperience() {
  const router = useAppRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const preloaderOverlayRef = useRef<HTMLDivElement>(null);
  const preloaderMainRef = useRef<HTMLDivElement>(null);
  const preloaderBottomRef = useRef<HTMLDivElement>(null);
  const splitTopLineRef = useRef<HTMLDivElement>(null);
  const splitBotLineRef = useRef<HTMLDivElement>(null);
  const percentRef = useRef<HTMLDivElement>(null);
  const heroTitleRef = useRef<HTMLHeadingElement>(null);
  const heroSubRef = useRef<HTMLParagraphElement>(null);
  const exitTimelineRef = useRef<gsap.core.Timeline | null>(null);

  const [replayKey, setReplayKey] = useState(0);
  const [isSettled, setIsSettled] = useState(false);
  const [isExiting, setIsExiting] = useState(false);

  const handleReplay = useCallback(() => {
    if (isExiting) return;
    setIsSettled(false);
    setReplayKey((k) => k + 1);
  }, [isExiting]);

  useEffect(() => {
    return () => {
      exitTimelineRef.current?.kill();
    };
  }, []);

  /**
   * Architectural exit transition when moving from `/` into any workspace page:
   * - Top-right 4-column nav cells lift & fade out while vertical dividers retract
   * - Center drafting console & footer dissolve calmly while brand stays anchored
   * - Hands off `transitionHint: "from-entrance"` so the left rail draws in seamlessly
   */
  const handleEnterWorkspace = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, href: string) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }

      event.preventDefault();
      if (isExiting) return;

      markEntranceSeenInSession();

      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (reducedMotion || !rootRef.current) {
        router.push(href, { transitionHint: "from-entrance" });
        return;
      }

      setIsExiting(true);
      const root = rootRef.current;

      const tl = gsap.timeline({
        defaults: { overwrite: "auto" },
        onComplete: () => {
          router.push(href, { transitionHint: "from-entrance" });
        },
      });
      exitTimelineRef.current = tl;

      // Top-right nav menu cells lift and dissolve as vertical rules retract upward
      tl.to(
        root.querySelectorAll("[data-heron-nav-cell]"),
        {
          y: -12,
          autoAlpha: 0,
          duration: 0.24,
          stagger: 0.03,
          ease: "power2.in",
        },
        0
      );
      tl.to(
        root.querySelectorAll("[data-heron-nav-cell] [data-heron-divider]"),
        {
          scaleY: 0,
          transformOrigin: "top center",
          duration: 0.2,
          stagger: 0.025,
          ease: "power2.in",
        },
        0
      );
      tl.to(
        root.querySelectorAll("[data-heron-replay]"),
        { autoAlpha: 0, duration: 0.16, ease: "power1.in" },
        0
      );

      // Center artwork stage and bottom editorial footer settle out
      tl.to(
        root.querySelectorAll("[data-heron-exit-stage]"),
        {
          y: 12,
          autoAlpha: 0,
          duration: 0.26,
          stagger: 0.04,
          ease: "power2.in",
        },
        0.04
      );
    },
    [isExiting, router]
  );

  // Keyboard shortcut: press R once settled to replay entrance smoothly
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() === "r" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        isSettled
      ) {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        handleReplay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleReplay, isSettled]);

  useGSAP(
    (context) => {
      const root = rootRef.current;
      const overlay = preloaderOverlayRef.current;
      const preloaderMain = preloaderMainRef.current;
      const preloaderBottom = preloaderBottomRef.current;
      const topLine = splitTopLineRef.current;
      const botLine = splitBotLineRef.current;
      const percentEl = percentRef.current;
      const titleEl = heroTitleRef.current;
      const subEl = heroSubRef.current;

      if (
        !root ||
        !overlay ||
        !preloaderMain ||
        !preloaderBottom ||
        !topLine ||
        !botLine ||
        !percentEl ||
        !titleEl ||
        !subEl
      ) {
        return;
      }

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const skipPreloader =
        reducedMotion || (replayKey === 0 && hasSeenEntranceInSession());

      // Instant coherent settled state for reduced-motion or same-session return visits
      if (skipPreloader) {
        gsap.set(overlay, { display: "none", pointerEvents: "none" });
        gsap.set(
          [
            "[data-heron-divider]",
            "[data-heron-arrow]",
            "[data-heron-logo]",
            "[data-heron-replay]",
            "[data-heron-nav-label]",
            "[data-heron-perimeter]",
            "[data-heron-cta-label]",
            "[data-heron-marquee]",
          ],
          { autoAlpha: 1, y: 0, scaleY: 1, clearProps: "transform" }
        );
        gsap.set([titleEl, subEl], { autoAlpha: 1, visibility: "visible" });
        setIsSettled(true);
        return;
      }

      let cancelled = false;
      const createdSplits: Array<{ revert: () => void }> = [];
      let masterTimeline: gsap.core.Timeline | null = null;
      let subTween: gsap.core.Tween | null = null;

      const startChoreography = () => {
        if (cancelled) return;

        context.add(() => {
          const splitEase = CustomEase.create("heronCurtain", "0.76, 0, 0.24, 1");
          const progressEase = CustomEase.create(
            "heronDraftPace",
            "0.24, 0.08, 0.26, 1"
          );
          const revealEase = CustomEase.create("heronTextOut", "0.19, 1, 0.22, 1");

          // Reset preloader shell cleanly (supports deterministic replay)
          gsap.set(overlay, {
            display: "block",
            autoAlpha: 1,
            pointerEvents: "all",
          });
          gsap.set(preloaderMain, {
            clipPath:
              "polygon(0% 0%, 100% 0%, 100% 50%, 0% 50%, 0% 50%, 100% 50%, 100% 100%, 0% 100%)",
          });
          gsap.set(preloaderBottom, { autoAlpha: 1 });
          gsap.set([topLine, botLine], {
            width: "0%",
            top: "50%",
            autoAlpha: 1,
          });
          gsap.set(percentEl, { autoAlpha: 0 });
          percentEl.textContent = "0%";

          // Hide settled hero chrome & typography prior to Phase 3
          gsap.set(
            [
              "[data-heron-divider]",
              "[data-heron-arrow]",
              "[data-heron-logo]",
              "[data-heron-replay]",
              "[data-heron-nav-label]",
              "[data-heron-perimeter]",
              "[data-heron-cta-label]",
              "[data-heron-marquee]",
            ],
            { autoAlpha: 0 }
          );
          gsap.set("[data-heron-divider]", { scaleY: 0, transformOrigin: "top center" });
          gsap.set("[data-heron-marquee]", { y: 14 });
          gsap.set(
            ["[data-preloader-statement]", "[data-preloader-spec]"],
            { autoAlpha: 0, y: 8 }
          );

          const logNodes = gsap.utils.toArray<HTMLElement>("[data-boot-log]", root);
          gsap.set(logNodes, { autoAlpha: 0, y: 4 });

          // Prepare wireframe SVG paths for GSAP DrawSVGPlugin
          const wireframeWrap = root.querySelector<HTMLElement>("[data-wireframe-svg]");
          const stage1 = gsap.utils.toArray<SVGElement>("[data-draw-stage='1']", root);
          const stage2 = gsap.utils.toArray<SVGElement>("[data-draw-stage='2']", root);
          const stage3 = gsap.utils.toArray<SVGElement>("[data-draw-stage='3']", root);
          const stage4 = gsap.utils.toArray<SVGElement>("[data-draw-stage='4']", root);
          const stage5 = gsap.utils.toArray<SVGElement>("[data-draw-stage='5']", root);
          const allDrawPaths = [...stage1, ...stage2, ...stage3, ...stage4, ...stage5];

          gsap.set(allDrawPaths, { drawSVG: "0%" });
          if (wireframeWrap) {
            gsap.set(wireframeWrap, { autoAlpha: 1, visibility: "visible" });
          }

          // Prepare GSAP SplitText mask for H1; keep subtitle hidden until Phase 3 so
          // its visual lines are measured at the exact reveal viewport width without CJK reflow
          gsap.set(titleEl, { visibility: "visible", autoAlpha: 1 });
          gsap.set(subEl, { visibility: "hidden", autoAlpha: 0 });
          const titleSplit = SplitText.create(titleEl, {
            type: "lines,chars",
            mask: "lines",
          });
          createdSplits.push(titleSplit);

          gsap.set(titleSplit.chars, { yPercent: 112, autoAlpha: 0 });

          let titleDone = false;
          let subDone = false;
          const checkSettled = () => {
            if (!cancelled && titleDone && subDone) {
              markEntranceSeenInSession();
              setIsSettled(true);
            }
          };

          // Track which boot log lines have already animated in
          const revealedLogs = new Set<number>();
          const progressState = { value: 0 };
          const slitState = { top: 50, bottom: 50 };

          const tl = gsap.timeline({
            defaults: { overwrite: "auto" },
          });
          masterTimeline = tl;

          /* ---------------------------------------------------------------
             PHASE 1: Initial hold -> Horizontal progress bar + DrawSVG
             wireframe drafting + bottom specs & sequential 001..010 logs
             --------------------------------------------------------------- */
          tl.addLabel("phase1", TIMING.initialHold);

          // Fade in progress % tag & bottom-left statement + center-right spec table
          tl.to(
            percentEl,
            { autoAlpha: 1, duration: 0.25, ease: "power2.out" },
            "phase1"
          );
          tl.to(
            ["[data-preloader-statement]", "[data-preloader-spec]"],
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.55,
              stagger: 0.08,
              ease: "power2.out",
            },
            "phase1+=0.08"
          );

          // Horizontal #FA3600 progress bar sweeps 0% -> 100% and drives 001..010 boot logs
          tl.to(
            progressState,
            {
              value: 100,
              duration: TIMING.preloadDuration,
              ease: progressEase,
              onUpdate: () => {
                const p = progressState.value;
                const widthStr = `${p.toFixed(2)}%`;
                topLine.style.width = widthStr;
                botLine.style.width = widthStr;
                percentEl.textContent = `${Math.round(p)}%`;

                for (let i = 0; i < PRELOADER_BOOT_LOGS.length; i += 1) {
                  if (p >= PRELOADER_BOOT_LOGS[i].threshold && !revealedLogs.has(i)) {
                    revealedLogs.add(i);
                    const node = logNodes[i];
                    if (node) {
                      gsap.to(node, {
                        autoAlpha: 1,
                        y: 0,
                        duration: 0.22,
                        ease: "power2.out",
                      });
                    }
                  }
                }
              },
            },
            "phase1"
          );

          // Choreographed 5-stage architectural wireframe DrawSVG sequence
          tl.to(
            stage1,
            {
              drawSVG: "100%",
              duration: 0.9,
              stagger: 0.035,
              ease: "power2.inOut",
            },
            "phase1+=0.04"
          );
          tl.to(
            stage2,
            {
              drawSVG: "100%",
              duration: 1.05,
              stagger: 0.03,
              ease: "power2.inOut",
            },
            "phase1+=0.48"
          );
          tl.to(
            stage3,
            {
              drawSVG: "100%",
              duration: 1.25,
              stagger: 0.018,
              ease: "power1.inOut",
            },
            "phase1+=1.05"
          );
          tl.to(
            stage4,
            {
              drawSVG: "100%",
              duration: 1.05,
              stagger: 0.022,
              ease: "power2.out",
            },
            "phase1+=1.72"
          );
          tl.to(
            stage5,
            {
              drawSVG: "100%",
              duration: 0.72,
              stagger: 0.005,
              ease: "power1.out",
            },
            "phase1+=2.35"
          );

          /* ---------------------------------------------------------------
             PHASE 2: Center #FA3600 line splits into TWO horizontal lines
             sweeping up & down while 8-point clip-path polygon peels open
             the monochrome shaded console & campus trees underneath
             --------------------------------------------------------------- */
          tl.addLabel("phase2", `phase1+=${TIMING.preloadDuration + TIMING.preSplitBeat}`);

          // Fade out % label & preloader bottom copy as the curtain begins to split
          tl.to(
            [percentEl, preloaderBottom],
            {
              autoAlpha: 0,
              duration: 0.34,
              ease: "power2.in",
            },
            "phase2"
          );

          // Animate the 8-point slit polygon and keep both #FA3600 lines locked to its edges
          tl.to(
            slitState,
            {
              top: 0,
              bottom: 100,
              duration: TIMING.splitDuration,
              ease: splitEase,
              onUpdate: () => {
                const t = slitState.top.toFixed(3);
                const b = slitState.bottom.toFixed(3);
                preloaderMain.style.clipPath = `polygon(0% 0%, 100% 0%, 100% ${t}%, 0% ${t}%, 0% ${b}%, 100% ${b}%, 100% 100%, 0% 100%)`;
                topLine.style.top = `${t}%`;
                botLine.style.top = `${b}%`;
              },
            },
            "phase2"
          );

          // Dissolve the two #FA3600 split lines right as they reach the top & bottom borders
          tl.to(
            [topLine, botLine],
            {
              autoAlpha: 0,
              duration: 0.22,
              ease: "power1.out",
            },
            `phase2+=${TIMING.splitDuration - 0.14}`
          );

          // Remove preloader overlay cleanly once slit reaches 0% / 100%
          tl.set(
            overlay,
            { display: "none", pointerEvents: "none" },
            `phase2+=${TIMING.splitDuration + 0.06}`
          );

          /* ---------------------------------------------------------------
             PHASE 3: Settled Hero Chrome, Blueprint Perimeter, Masked Type
             & Marquee Cascade (after the crisp framedBeat pause)
             --------------------------------------------------------------- */
          tl.addLabel(
            "phase3",
            `phase2+=${TIMING.splitDuration + TIMING.framedBeat}`
          );

          // Step 3a: Structural vertical dividers & accent arrows appear first
          tl.to(
            "[data-heron-divider]",
            {
              autoAlpha: 1,
              scaleY: 1,
              duration: 0.45,
              stagger: TIMING.chromeStagger,
              ease: "power2.out",
            },
            "phase3"
          );
          tl.to(
            "[data-heron-arrow]",
            {
              autoAlpha: 1,
              duration: 0.36,
              stagger: 0.08,
              ease: "power2.out",
            },
            "phase3+=0.08"
          );

          // Step 3b: Logo, nav items, perimeter corner `+` / ruler ticks, & SplitText H1
          tl.to(
            ["[data-heron-logo]", "[data-heron-nav-label]"],
            {
              autoAlpha: 1,
              duration: 0.46,
              stagger: 0.04,
              ease: "power2.out",
            },
            "phase3+=0.18"
          );
          tl.to(
            "[data-heron-perimeter]",
            {
              autoAlpha: 1,
              duration: 0.52,
              ease: "power2.out",
            },
            "phase3+=0.2"
          );
          tl.to(
            titleSplit.chars,
            {
              yPercent: 0,
              autoAlpha: 1,
              duration: TIMING.headlineDuration,
              stagger: 0.028,
              ease: revealEase,
              onComplete: () => {
                if (cancelled) return;
                titleSplit.revert();
                titleDone = true;
                checkSettled();
              },
            },
            "phase3+=0.22"
          );

          // Step 3c: Native-Range masked subtitle lines, CTA label, marquee & micro replay trigger
          tl.call(
            () => {
              if (cancelled) return;
              context.add(() => {
                const subSplit = splitVisualLinesWithMask(subEl);
                createdSplits.push(subSplit);
                gsap.set(subSplit.lines, { yPercent: 112, autoAlpha: 0 });
                gsap.set(subEl, { visibility: "visible", autoAlpha: 1 });
                subTween = gsap.to(subSplit.lines, {
                  yPercent: 0,
                  autoAlpha: 1,
                  duration: TIMING.subtitleDuration,
                  stagger: 0.11,
                  ease: revealEase,
                  onComplete: () => {
                    if (cancelled) return;
                    subSplit.revert();
                    subDone = true;
                    checkSettled();
                  },
                });
              });
            },
            undefined,
            "phase3+=0.42"
          );
          tl.to(
            "[data-heron-cta-label]",
            {
              autoAlpha: 1,
              duration: 0.4,
              ease: "power2.out",
            },
            "phase3+=0.48"
          );
          tl.to(
            "[data-heron-marquee]",
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.52,
              ease: "power2.out",
            },
            "phase3+=0.56"
          );
          tl.to(
            "[data-heron-replay]",
            {
              autoAlpha: 1,
              duration: 0.4,
              ease: "power2.out",
            },
            "phase3+=0.72"
          );
        });
      };

      // Wait for webfonts before splitting lines so word masks measure accurately
      const fontsReady =
        typeof document !== "undefined" && "fonts" in document
          ? document.fonts.ready
          : Promise.resolve();

      void fontsReady.then(startChoreography);

      return () => {
        cancelled = true;
        masterTimeline?.kill();
        subTween?.kill();
        createdSplits.forEach((split) => split.revert());
      };
    },
    { scope: rootRef, dependencies: [replayKey] }
  );

  return (
    <div ref={rootRef} className={`${styles.heronRoot} ${styles.paperGrain}`}>
      <div className={styles.frameShell}>
        {/* ===============================================================
            UNDERLYING SETTLED HERO LAYER
            =============================================================== */}
        <div className={styles.heroLayer}>
          {/* Top Navigation Bar */}
          <header className={styles.header}>
            <div className={styles.headerLogoWrap}>
              <button
                type="button"
                className={styles.headerLogoBtn}
                data-heron-logo
                onClick={isSettled ? handleReplay : undefined}
                title="南开校招 — 点击重播开场动画"
              >
                <KairosBrandMark className={styles.logoMark} />
                <KairosWordmark className={styles.logoWordmark} />
              </button>

              <button
                type="button"
                className={styles.replayMicroBtn}
                data-heron-replay
                onClick={handleReplay}
                disabled={!isSettled}
                title="重播开场动画 (快捷键 R)"
              >
                <span aria-hidden="true">↻</span>
                <span>重播</span>
              </button>
            </div>

            {HERON_NAV_ITEMS.map((item, idx) => {
              const responsiveClass =
                idx === 1 || idx === 2
                  ? `${styles.navCellHideTablet} ${styles.navCellHideMobile}`
                  : idx !== 3
                    ? styles.navCellHideMobile
                    : "";

              return (
                <AppLink
                  key={item.label}
                  href={item.href}
                  data-heron-nav-cell="true"
                  onClick={(event) => handleEnterWorkspace(event, item.href)}
                  className={`${styles.navCell} ${
                    item.isAccent ? styles.navCellAccent : ""
                  } ${responsiveClass}`}
                >
                  <span className={styles.navCellDivider} data-heron-divider aria-hidden="true" />
                  <span className={styles.navCellLabel} data-heron-nav-label>
                    {item.label}
                  </span>
                  {item.isAccent && (
                    <span className={styles.navArrow} data-heron-arrow>
                      <ArrowRightIcon />
                    </span>
                  )}
                </AppLink>
              );
            })}
          </header>

          {/* Center Shaded Artwork Stage */}
          <main className={styles.heroStage} data-heron-exit-stage="true">
            <BlueprintPerimeter />

            <div className={styles.artworkFrameBox}>
              <CareerDeskArtwork mode="shaded" className={styles.artworkSvg} />
              <CanvasCrosshairOverlay key={replayKey} interactive={isSettled && !isExiting} />
            </div>
          </main>

          {/* Bottom Hero Content Row */}
          <footer className={styles.heroFooter} data-heron-exit-stage="true">
            <div className={styles.heroTitleCell}>
              <h1 ref={heroTitleRef} className={styles.heroTitle}>
                {HERO_HEADLINE_LINES[0]}
                <br />
                {HERO_HEADLINE_LINES[1]}
              </h1>
            </div>

            <div className={styles.heroSubCell}>
              <span
                className={styles.footerVerticalRule}
                data-heron-divider
                aria-hidden="true"
              />
              <p ref={heroSubRef} className={styles.heroSubText}>
                同步来自{" "}
                <span className={styles.heroSubHighlight}>南开就业信息网</span>{" "}
                的公开招聘公告，规范整理岗位字段并保留原始要求；支持行情统计、一键收藏与本地采集更新。
              </p>
            </div>

            <AppLink
              href="/jobs"
              onClick={(event) => handleEnterWorkspace(event, "/jobs")}
              className={styles.heroCtaCell}
            >
              <span
                className={styles.footerVerticalRule}
                data-heron-divider
                aria-hidden="true"
              />
              <span className={styles.heroCtaLabel} data-heron-cta-label>
                浏览全部岗位
              </span>
              <span className={styles.heroCtaArrow} data-heron-arrow>
                <ArrowRightIcon />
              </span>
            </AppLink>

            <div className={styles.heroMarqueeCell}>
              <span
                className={styles.footerVerticalRule}
                data-heron-divider
                aria-hidden="true"
              />
              <span
                className={styles.marqueeTopRule}
                data-heron-divider
                aria-hidden="true"
              />
              <div className={styles.marqueeViewport} data-heron-marquee>
                {[0, 1, 2].map((dup) => (
                  <div
                    key={dup}
                    className={styles.marqueeTrack}
                    aria-hidden={dup > 0}
                  >
                    {HERO_MARQUEE_ITEMS.map((item) => (
                      <span key={`${dup}-${item.id}`} className={styles.marqueeItem}>
                        <MarqueeGlyph type={item.icon} />
                        <span>{item.label}</span>
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </footer>
        </div>

        {/* ===============================================================
            PRELOADER OVERLAY (Phase 1 Wireframe + Phase 2 Curtain Split)
            =============================================================== */}
        <div
          ref={preloaderOverlayRef}
          className={styles.preloaderOverlay}
          aria-hidden={isSettled}
        >
          <div
            ref={preloaderMainRef}
            className={`${styles.preloaderMain} ${styles.paperGrain}`}
          >
            {/* Exact top spacer matching header height for 0.00px artwork alignment */}
            <div className={styles.preloaderTopSpacer} aria-hidden="true" />

            {/* Exact center artwork container matching heroStage */}
            <div className={styles.preloaderArtworkStage}>
              <div className={styles.artworkFrameBox}>
                <div
                  className={styles.wireframeSvg}
                  data-wireframe-svg
                >
                  <CareerDeskArtwork
                    mode="wireframe"
                    className={styles.artworkSvg}
                  />
                </div>
              </div>
            </div>

            {/* Bottom 3-column architectural preloader telemetry */}
            <div ref={preloaderBottomRef} className={styles.preloaderBottomBand}>
              <div
                className={styles.preloaderStatement}
                data-preloader-statement
              >
                {PRELOADER_STATEMENT_LINES.map((line) => (
                  <div key={line}>{line}</div>
                ))}
              </div>

              <div className={styles.preloaderSpecBlock} data-preloader-spec>
                <div className={styles.preloaderSpecHeader}>
                  {PRELOADER_SPEC_TITLE}
                </div>
                <div className={styles.preloaderSpecGrid}>
                  {PRELOADER_SPECS.map((entry) => (
                    <div
                      key={entry.label}
                      style={{ display: "contents" }}
                    >
                      <span className={styles.preloaderSpecKey}>
                        {entry.label}
                      </span>
                      <span className={styles.preloaderSpecVal}>
                        {entry.lines.map((line) => (
                          <div key={line}>{line}</div>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={styles.preloaderLogBlock}>
                {PRELOADER_BOOT_LOGS.map((item) => (
                  <div
                    key={item.code}
                    className={styles.preloaderLogLine}
                    data-boot-log
                  >
                    <span className={styles.preloaderLogCode}>{item.code}</span>
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Horizontal #FA3600 progress bar that splits into two outward-sweeping blades */}
          <div className={styles.splitLinesHost} aria-hidden="true">
            <div ref={percentRef} className={styles.progressPercentTag}>
              0%
            </div>
            <div ref={splitTopLineRef} className={styles.splitLine} />
            <div ref={splitBotLineRef} className={styles.splitLine} />
          </div>
        </div>
      </div>
    </div>
  );
}
