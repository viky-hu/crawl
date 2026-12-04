import { useMemo } from "react";

export type ArtworkMode = "wireframe" | "shaded";

interface CareerDeskArtworkProps {
  mode: ArtworkMode;
  className?: string;
}

interface BranchSegment {
  d: string;
  width: number;
}

interface GinkgoLeaf {
  cx: number;
  cy: number;
  angle: number;
  scale: number;
}

/**
 * Deterministic PRNG (Mulberry32) so server and client render identical
 * organic pen-and-ink campus foliage paths with zero hydration mismatch.
 */
function createSeededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildInkTree(options: {
  baseX: number;
  baseY: number;
  trunkHeight: number;
  leanAngle: number;
  seed: number;
  maxDepth: number;
  initialWidth: number;
}): { branches: BranchSegment[]; leaves: GinkgoLeaf[] } {
  const rand = createSeededRandom(options.seed);
  const branches: BranchSegment[] = [];
  const leaves: GinkgoLeaf[] = [];

  const grow = (
    x: number,
    y: number,
    length: number,
    angleRad: number,
    width: number,
    depth: number
  ) => {
    const midBend = (rand() - 0.5) * 0.22;
    const endX = x + Math.cos(angleRad) * length;
    const endY = y + Math.sin(angleRad) * length;
    const ctrlX = x + Math.cos(angleRad + midBend) * (length * 0.55);
    const ctrlY = y + Math.sin(angleRad + midBend) * (length * 0.55);

    branches.push({
      d: `M${x.toFixed(1)} ${y.toFixed(1)} Q${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
      width: Number(width.toFixed(2)),
    });

    if (depth >= options.maxDepth || length < 9) {
      if (rand() > 0.35) {
        leaves.push({
          cx: Number(endX.toFixed(1)),
          cy: Number(endY.toFixed(1)),
          angle: Number(((angleRad * 180) / Math.PI + 90).toFixed(1)),
          scale: Number((0.68 + rand() * 0.5).toFixed(2)),
        });
      }
      return;
    }

    const childCount = depth === 0 ? 3 : depth < 3 ? 2 + (rand() > 0.62 ? 1 : 0) : 2;
    for (let i = 0; i < childCount; i += 1) {
      const spreadBase =
        childCount === 3
          ? (i - 1) * 0.44
          : (i === 0 ? -1 : 1) * (0.28 + rand() * 0.24);
      const jitter = (rand() - 0.5) * 0.16;
      const nextAngle = angleRad + spreadBase + jitter;
      const nextLen = length * (0.64 + rand() * 0.14);
      const nextWidth = Math.max(0.55, width * 0.66);
      // Spawn lower limbs slightly down the trunk for natural silhouette
      const startT = depth === 0 ? 0.62 + i * 0.17 : 0.88 + rand() * 0.12;
      const sx = x + (endX - x) * Math.min(1, startT);
      const sy = y + (endY - y) * Math.min(1, startT);
      grow(sx, sy, nextLen, nextAngle, nextWidth, depth + 1);
    }
  };

  // Root flare + main trunk growing upward (-PI/2)
  grow(
    options.baseX,
    options.baseY,
    options.trunkHeight,
    -Math.PI / 2 + options.leanAngle,
    options.initialWidth,
    0
  );

  return { branches, leaves };
}

/** Baseline ruler tick x-coordinates (shared 1:1 between wireframe & shaded) */
const BASELINE_TICKS = Array.from({ length: 65 }, (_, i) => 128 + i * 16);

/** Rotary dial radial calibration ticks (-135deg to +135deg) */
const DIAL_TICKS = Array.from({ length: 13 }, (_, i) => {
  const deg = -225 + i * 22.5;
  const rad = (deg * Math.PI) / 180;
  const cx = 498;
  const cy = 446;
  return {
    x1: Number((cx + Math.cos(rad) * 47).toFixed(1)),
    y1: Number((cy + Math.sin(rad) * 47).toFixed(1)),
    x2: Number((cx + Math.cos(rad) * (i % 3 === 0 ? 54 : 51)).toFixed(1)),
    y2: Number((cy + Math.sin(rad) * (i % 3 === 0 ? 54 : 51)).toFixed(1)),
  };
});

/**
 * Clean 5-axis pentagonal competence radar geometry (center 542, 260, R=58).
 * Every data vertex lies strictly on one of the 5 radial axes for instant clarity.
 */
const RADAR_CX = 542;
const RADAR_CY = 260;
const RADAR_R = 58;
const RADAR_AXES = [
  { label: "匹配", angleDeg: -90, value: 0.88, dx: 0, dy: -10, anchor: "middle" as const },
  { label: "技能", angleDeg: -18, value: 0.74, dx: 7, dy: 4, anchor: "start" as const },
  { label: "经历", angleDeg: 54, value: 0.84, dx: 6, dy: 11, anchor: "start" as const },
  { label: "成长", angleDeg: 126, value: 0.58, dx: -6, dy: 11, anchor: "end" as const },
  { label: "专业", angleDeg: 198, value: 0.78, dx: -7, dy: 4, anchor: "end" as const },
].map((axis) => {
  const rad = (axis.angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    ...axis,
    outerX: Number((RADAR_CX + cos * RADAR_R).toFixed(1)),
    outerY: Number((RADAR_CY + sin * RADAR_R).toFixed(1)),
    dataX: Number((RADAR_CX + cos * RADAR_R * axis.value).toFixed(1)),
    dataY: Number((RADAR_CY + sin * RADAR_R * axis.value).toFixed(1)),
    labelX: Number((RADAR_CX + cos * RADAR_R + axis.dx).toFixed(1)),
    labelY: Number((RADAR_CY + sin * RADAR_R + axis.dy).toFixed(1)),
  };
});

function buildPentagonPoints(scale: number): string {
  return RADAR_AXES.map((axis) => {
    const rad = (axis.angleDeg * Math.PI) / 180;
    const x = RADAR_CX + Math.cos(rad) * RADAR_R * scale;
    const y = RADAR_CY + Math.sin(rad) * RADAR_R * scale;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
}

const RADAR_WEB_RINGS = [1, 0.66, 0.33].map((scale) => ({
  scale,
  points: buildPentagonPoints(scale),
}));

const RADAR_DATA_POINTS = RADAR_AXES.map((a) => `${a.dataX},${a.dataY}`).join(" ");

/** Three separated right-trapezoid index folder tabs (7px clean gap, zero crossing) */
const FOLDER_TABS = [
  { xLeft: 892, xTopRight: 932, xBotRight: 941, yTop: 182, fill: "#EAEBDC" },
  { xLeft: 948, xTopRight: 992, xBotRight: 1002, yTop: 172, fill: "#D5D5C9" },
  { xLeft: 1009, xTopRight: 1049, xBotRight: 1058, yTop: 186, fill: "#E4E4D7" },
];

/** Perforated Braun-style acoustic / telemetry dot matrix */
const MATRIX_DOTS = Array.from({ length: 24 }, (_, idx) => {
  const col = idx % 6;
  const row = Math.floor(idx / 6);
  return {
    cx: 740 + col * 18,
    cy: 410 + row * 12,
  };
});

/** Offer dispatch slip barcode vertical strokes */
const BARCODE_LINES = [
  0, 4, 7, 12, 15, 20, 23, 28, 34, 38, 41, 47, 51, 56, 59, 65, 70, 74, 80, 84, 89, 92,
].map((offset, idx) => ({
  x: 932 + offset,
  heavy: idx % 4 === 0 || idx % 7 === 0,
}));

/** Stepped lower-left archival dossier tray tiers */
const DOSSIER_TRAY_TIERS = [0, 1, 2, 3, 4, 5, 6].map((idx) => ({
  y: 432 + idx * 16,
  idx,
}));

/** Role dispatch telemetry bars inside central monitor */
const ROLE_BARS = [
  { y: 196, fillW: 132, labelW: 62 },
  { y: 224, fillW: 108, labelW: 54 },
  { y: 252, fillW: 146, labelW: 70 },
  { y: 280, fillW: 94, labelW: 48 },
];

/** Three vertical calibration fader sliders */
const FADER_COLUMNS = [
  { x: 594, knobY: 422 },
  { x: 640, knobY: 454 },
  { x: 686, knobY: 436 },
];

/**
 * Dual-layer coordinate-locked vector illustration of the KAIROS HR
 * Campus Recruitment Dispatch & Talent Matching Console (1280 x 640).
 *
 * - `mode="wireframe"`: pure #282828 CAD drafting lines tagged with `data-draw-stage`
 *   for choreographed GSAP DrawSVGPlugin line drawing during the preloader.
 * - `mode="shaded"`: 1:1 coordinate-matched stippled monochrome engraving with
 *   45-degree cast shadows, glass glare, flanking organic campus ginkgo trees,
 *   and recessed tonal depth revealed by the Phase 2 vertical curtain split.
 */
export function CareerDeskArtwork({ mode, className }: CareerDeskArtworkProps) {
  const isShaded = mode === "shaded";
  const prefix = isShaded ? "ksh" : "kwf";

  const trees = useMemo(() => {
    if (!isShaded) return null;
    return {
      leftBack: buildInkTree({
        baseX: 118,
        baseY: 548,
        trunkHeight: 112,
        leanAngle: -0.09,
        seed: 104729,
        maxDepth: 4,
        initialWidth: 3.4,
      }),
      leftFront: buildInkTree({
        baseX: 156,
        baseY: 548,
        trunkHeight: 138,
        leanAngle: -0.05,
        seed: 224737,
        maxDepth: 5,
        initialWidth: 4.8,
      }),
      rightBack: buildInkTree({
        baseX: 1162,
        baseY: 548,
        trunkHeight: 108,
        leanAngle: 0.08,
        seed: 350377,
        maxDepth: 4,
        initialWidth: 3.4,
      }),
      rightFront: buildInkTree({
        baseX: 1122,
        baseY: 548,
        trunkHeight: 134,
        leanAngle: 0.05,
        seed: 479909,
        maxDepth: 5,
        initialWidth: 4.6,
      }),
    };
  }, [isShaded]);

  // Shared stroke helper: wireframe paths carry data-draw-stage for GSAP DrawSVGPlugin
  const stageAttr = (stage: number) =>
    isShaded ? {} : { "data-draw-stage": String(stage) };

  const primaryStroke = "#282828";
  const fineStroke = isShaded ? "#3A3A36" : "#282828";

  return (
    <svg
      className={className}
      viewBox="0 0 1280 640"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Precision monochrome drafting illustration of the KAIROS HR campus recruitment dispatch console, candidate dossier archive, employer catalog, and flanking campus trees"
    >
      {isShaded && (
        <defs>
          {/* Warm lit surface fine stipple */}
          <pattern
            id={`${prefix}-stipple-light`}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
          >
            <rect width="8" height="8" fill="#EAEBDC" />
            <circle cx="1.5" cy="2" r="0.55" fill="#4A4A44" fillOpacity="0.24" />
            <circle cx="5.5" cy="1.2" r="0.45" fill="#383834" fillOpacity="0.18" />
            <circle cx="3.8" cy="5.4" r="0.6" fill="#4A4A44" fillOpacity="0.22" />
            <circle cx="7.1" cy="6.6" r="0.45" fill="#282828" fillOpacity="0.18" />
          </pattern>

          {/* Mid-tone brushed aluminum / concrete stipple */}
          <pattern
            id={`${prefix}-stipple-mid`}
            width="7"
            height="7"
            patternUnits="userSpaceOnUse"
          >
            <rect width="7" height="7" fill="#C9C9BF" />
            <circle cx="1.2" cy="1.4" r="0.65" fill="#383834" fillOpacity="0.34" />
            <circle cx="4.5" cy="2.1" r="0.5" fill="#282828" fillOpacity="0.28" />
            <circle cx="2.8" cy="4.8" r="0.7" fill="#383834" fillOpacity="0.36" />
            <circle cx="6.0" cy="5.5" r="0.55" fill="#282828" fillOpacity="0.3" />
            <circle cx="0.8" cy="6.2" r="0.45" fill="#4A4A44" fillOpacity="0.26" />
          </pattern>

          {/* Deep stippled shadow tone */}
          <pattern
            id={`${prefix}-stipple-dark`}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <rect width="6" height="6" fill="#8C8C84" />
            <circle cx="1" cy="1" r="0.75" fill="#282828" fillOpacity="0.52" />
            <circle cx="3.8" cy="1.6" r="0.65" fill="#282828" fillOpacity="0.44" />
            <circle cx="2.2" cy="3.8" r="0.8" fill="#282828" fillOpacity="0.55" />
            <circle cx="5.0" cy="4.4" r="0.7" fill="#282828" fillOpacity="0.48" />
            <circle cx="0.8" cy="5.2" r="0.6" fill="#383834" fillOpacity="0.46" />
          </pattern>

          {/* Architectural 45-degree pen-and-ink cast shadow hatch */}
          <pattern
            id={`${prefix}-hatch-45`}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke="#282828"
              strokeWidth="1.05"
              strokeOpacity="0.36"
            />
          </pattern>

          {/* Fine cross-hatch for recessed dark bays */}
          <pattern
            id={`${prefix}-crosshatch`}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 6L6 0M-1 1L1 -1M5 7L7 5"
              stroke="#282828"
              strokeWidth="0.9"
              strokeOpacity="0.42"
            />
            <path
              d="M0 0L6 6M-1 5L1 7M5 -1L7 1"
              stroke="#282828"
              strokeWidth="0.65"
              strokeOpacity="0.22"
            />
          </pattern>

          {/* Subtle recessed shadow wash gradients */}
          <linearGradient id={`${prefix}-cavity-grad`} x1="0" y1="0" x2="0.85" y2="1">
            <stop offset="0%" stopColor="#32322E" stopOpacity="0.92" />
            <stop offset="45%" stopColor="#5D5D57" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#A9A9A0" stopOpacity="0.25" />
          </linearGradient>

          <linearGradient id={`${prefix}-rail-grad`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#EAEBDC" />
            <stop offset="22%" stopColor="#6E6E68" />
            <stop offset="52%" stopColor="#383834" />
            <stop offset="100%" stopColor="#262623" />
          </linearGradient>

          <linearGradient id={`${prefix}-screen-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E6E7DA" />
            <stop offset="55%" stopColor="#F4F4ED" />
            <stop offset="100%" stopColor="#ECECE2" />
          </linearGradient>

          <linearGradient id={`${prefix}-tray-shadow`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#282828" stopOpacity="0.55" />
            <stop offset="48%" stopColor="#6D6D67" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#EAEBDC" stopOpacity="0" />
          </linearGradient>

          <clipPath id={`${prefix}-screen-clip`}>
            <rect x="434" y="138" width="412" height="214" />
          </clipPath>

          {/* Clip flanking tree roots razor-flush at the y=548 ground baseline */}
          <clipPath id={`${prefix}-trees-above-ground`}>
            <rect x="0" y="0" width="1280" height="548" />
          </clipPath>
        </defs>
      )}

      {/* ================================================================= */}
      {/* LAYER A (SHADED ONLY): FLANKING ORGANIC CAMPUS GINKGO INK TREES   */}
      {/* Mirrors Heron's signature machine-precision + ink foliage pairing */}
      {/* ================================================================= */}
      {isShaded && trees && (
        <g clipPath={`url(#${prefix}-trees-above-ground)`} aria-hidden="true">
          {/* Background depth ghost trees */}
          <g stroke="#B8B8B0" strokeLinecap="round" fill="none" opacity="0.82">
            {trees.leftBack.branches.map((b, i) => (
              <path key={`lb-${i}`} d={b.d} strokeWidth={b.width} />
            ))}
            {trees.rightBack.branches.map((b, i) => (
              <path key={`rb-${i}`} d={b.d} strokeWidth={b.width} />
            ))}
          </g>

          {/* Foreground high-contrast ink trees */}
          <g stroke="#282828" strokeLinecap="round" fill="none">
            {trees.leftFront.branches.map((b, i) => (
              <path key={`lf-${i}`} d={b.d} strokeWidth={b.width} />
            ))}
            {trees.rightFront.branches.map((b, i) => (
              <path key={`rf-${i}`} d={b.d} strokeWidth={b.width} />
            ))}
          </g>

          {/* Delicate ink-drawn ginkgo fan-leaf accents on branch tips */}
          <g fill="#282828" fillOpacity="0.72">
            {[...trees.leftFront.leaves, ...trees.rightFront.leaves].map((leaf, i) => (
              <path
                key={`gl-${i}`}
                d="M0 0 C-3.2 -3.6 -4.6 -7.2 -1.2 -8.2 C-0.3 -6.8 0 -5.6 0 -5.6 C0 -5.6 0.3 -6.8 1.2 -8.2 C4.6 -7.2 3.2 -3.6 0 0 Z"
                transform={`translate(${leaf.cx} ${leaf.cy}) rotate(${leaf.angle}) scale(${leaf.scale})`}
              />
            ))}
          </g>
        </g>
      )}

      {/* ================================================================= */}
      {/* LAYER B (SHADED ONLY): MONOCHROME TONAL FILLS, STIPPLE & SHADOWS  */}
      {/* 1:1 coordinate locked beneath the exact shared vector linework    */}
      {/* ================================================================= */}
      {isShaded && (
        <g aria-hidden="true">
          {/* --- LEFT WING: Candidate Dossier & Curriculum Vitae Bay --- */}
          <rect x="196" y="152" width="208" height="396" fill={`url(#${prefix}-stipple-light)`} />
          {/* Left architectural inner cavity shadow */}
          <rect x="208" y="160" width="196" height="246" fill={`url(#${prefix}-stipple-mid)`} />
          <polygon
            points="208,160 404,160 404,200 248,200 208,240"
            fill={`url(#${prefix}-cavity-grad)`}
            opacity="0.58"
          />

          {/* 3 Staggered Candidate Dossier / CV Folios with 45deg cast shadows */}
          {/* Back folio shadow + sheet */}
          <polygon points="348,176 364,192 364,390 234,390 218,374 348,374" fill="#282828" fillOpacity="0.24" />
          <rect x="218" y="170" width="130" height="204" fill="#DDDDCF" />
          {/* Mid folio shadow + sheet */}
          <polygon points="364,190 380,206 380,398 248,398 232,386 364,386" fill="#282828" fillOpacity="0.3" />
          <rect x="232" y="184" width="132" height="202" fill="#E9E9DC" />
          {/* Front primary dossier cast shadow (45deg down-right onto cavity) */}
          <polygon
            points="386,200 404,218 404,406 266,406 248,396 386,396"
            fill={`url(#${prefix}-stipple-dark)`}
          />
          <polygon
            points="386,200 404,218 404,406 266,406 248,396 386,396"
            fill={`url(#${prefix}-hatch-45)`}
          />
          {/* Front primary Candidate Dossier surface */}
          <rect x="248" y="200" width="138" height="196" fill="#F4F4ED" />
          {/* Portrait frame recessed shading */}
          <rect x="264" y="216" width="44" height="48" fill={`url(#${prefix}-stipple-light)`} />
          <path
            d="M272 264 C272 251 278 246 286 246 C294 246 300 251 300 264 Z"
            fill="#666660"
            fillOpacity="0.52"
          />
          <circle cx="286" cy="234" r="7.5" fill="#666660" fillOpacity="0.52" />
          {/* Dossier headline solid ink bar */}
          <rect x="318" y="220" width="52" height="6" fill="#383834" />
          <rect x="318" y="232" width="38" height="3.5" fill="#9D9D95" />
          {/* Academic verified octagon seal */}
          <polygon
            points="281,346 291,346 298,353 298,363 291,370 281,370 274,363 274,353"
            fill={`url(#${prefix}-stipple-mid)`}
          />

          {/* Lower-Left Stepped Archival Paper Intake Tray */}
          <rect x="166" y="416" width="238" height="132" fill={`url(#${prefix}-stipple-light)`} />
          {/* Cheek walls */}
          <rect x="166" y="416" width="18" height="132" fill={`url(#${prefix}-stipple-mid)`} />
          <rect x="372" y="416" width="32" height="132" fill={`url(#${prefix}-stipple-light)`} />
          {/* Diagonal cast shadow across lower-left stepped tray from cheek wall */}
          <polygon
            points="184,416 226,458 226,548 184,548"
            fill={`url(#${prefix}-hatch-45)`}
            opacity="0.75"
          />
          {/* Individual stepped dossier tiers with crisp horizontal under-lip shadows */}
          {DOSSIER_TRAY_TIERS.map((tier) => (
            <g key={`tier-sh-${tier.idx}`}>
              <rect
                x="184"
                y={tier.y}
                width="188"
                height="16"
                fill={tier.idx % 2 === 0 ? "#EAEBDC" : "#E1E1D4"}
              />
              <rect
                x="184"
                y={tier.y}
                width="188"
                height="6.5"
                fill={`url(#${prefix}-tray-shadow)`}
              />
            </g>
          ))}
          {/* Cast shadow from front parapet onto tray */}
          <polygon
            points="372,416 404,448 404,548 372,548"
            fill={`url(#${prefix}-stipple-mid)`}
            opacity="0.55"
          />

          {/* --- RIGHT WING: Employer Directory Catalog & Dispatch Printer --- */}
          <rect x="876" y="152" width="208" height="396" fill={`url(#${prefix}-stipple-light)`} />
          <rect x="876" y="160" width="196" height="246" fill={`url(#${prefix}-stipple-mid)`} />
          {/* Dramatic 45deg top-left cast shadow across right wing from central steel rail */}
          <polygon
            points="876,152 940,216 940,406 876,406"
            fill={`url(#${prefix}-stipple-dark)`}
            opacity="0.62"
          />
          <polygon
            points="876,152 940,216 940,406 876,406"
            fill={`url(#${prefix}-hatch-45)`}
            opacity="0.72"
          />

          {/* Open top index tabs (clean 7px spacing, flush on y=204) */}
          {FOLDER_TABS.map((tab, idx) => (
            <polygon
              key={`tab-sh-${idx}`}
              points={`${tab.xLeft},204 ${tab.xLeft},${tab.yTop} ${tab.xTopRight},${tab.yTop} ${tab.xBotRight},204`}
              fill={tab.fill}
            />
          ))}

          {/* 3 Archival Employer Index Drawers */}
          {[204, 268, 332].map((dy, idx) => (
            <g key={`drw-sh-${idx}`}>
              <rect
                x="888"
                y={dy}
                width="176"
                height="56"
                fill={`url(#${prefix}-stipple-light)`}
              />
              {/* Top & left bevel highlight + right/bottom depth shadow */}
              <rect x="888" y={dy + 50} width="176" height="6" fill="#282828" fillOpacity="0.22" />
              {/* Label frame */}
              <rect x="932" y={dy + 10} width="88" height="18" fill="#F4F4ED" />
              {/* Recessed charcoal drawer pull slot + cast shadow */}
              <polygon
                points={`948,${dy + 34} 1004,${dy + 34} 1012,${dy + 48} 956,${dy + 48}`}
                fill="#282828"
                fillOpacity="0.22"
              />
              <rect x="948" y={dy + 34} width="56" height="8" fill="#2E2E2A" />
            </g>
          ))}

          {/* Lower-Right Offer & Interview Dispatch Plinth */}
          <rect x="876" y="408" width="238" height="140" fill={`url(#${prefix}-stipple-mid)`} />
          <polygon
            points="876,408 938,470 938,548 876,548"
            fill={`url(#${prefix}-stipple-dark)`}
            opacity="0.72"
          />
          <polygon
            points="876,408 938,470 938,548 876,548"
            fill={`url(#${prefix}-crosshatch)`}
            opacity="0.55"
          />
          {/* Sloped top bezel of dispatch printer */}
          <rect x="886" y="414" width="186" height="32" fill={`url(#${prefix}-stipple-light)`} />
          {/* Dark horizontal paper feed slot */}
          <rect x="902" y="432" width="152" height="9" fill="#232320" />
          {/* Ejecting Offer Dispatch Slip 45deg cast shadow */}
          <polygon
            points="1040,438 1062,460 1062,546 936,546 916,532 1040,532"
            fill="#282828"
            fillOpacity="0.32"
          />
          {/* Bright warm paper Offer Dispatch Slip */}
          <rect x="916" y="438" width="124" height="94" fill="#F4F4ED" />
          <rect x="916" y="438" width="124" height="10" fill={`url(#${prefix}-tray-shadow)`} />
          {/* Stamped verification seal block on dispatch slip */}
          <rect x="932" y="454" width="26" height="12" fill="#383834" />

          {/* --- CENTRAL MASTER CONSOLE: Opportunity Match Matrix --- */}
          {/* Main chassis shell */}
          <rect x="420" y="114" width="440" height="434" fill={`url(#${prefix}-stipple-light)`} />
          {/* Upper hood recessed shadow */}
          <rect x="420" y="114" width="440" height="24" fill={`url(#${prefix}-stipple-mid)`} />

          {/* Recessed Glass Display Aperture */}
          <rect x="434" y="138" width="412" height="214" fill={`url(#${prefix}-screen-bg)`} />
          <g clipPath={`url(#${prefix}-screen-clip)`}>
            {/* Deep recessed top & left aperture drop shadow */}
            <rect x="434" y="138" width="412" height="14" fill="#282828" fillOpacity="0.34" />
            <rect x="434" y="138" width="16" height="214" fill="#282828" fillOpacity="0.28" />
            {/* Architectural 45-degree diagonal glass reflection sheen */}
            <polygon
              points="460,138 524,138 434,228 434,164"
              fill="#FFFFFF"
              fillOpacity="0.45"
            />
            <polygon
              points="544,138 566,138 434,270 434,248"
              fill="#FFFFFF"
              fillOpacity="0.32"
            />
            <polygon
              points="726,138 784,138 570,352 512,352"
              fill="#FFFFFF"
              fillOpacity="0.26"
            />
            {/* Top telemetry strip shade */}
            <rect x="448" y="154" width="384" height="18" fill="#E3E4D7" />
            <rect x="456" y="159" width="28" height="8" fill="#383834" />
            {/* Clean 5-axis pentagonal competence radar fills & labels */}
            <polygon
              points={RADAR_WEB_RINGS[0].points}
              fill="#EAEBDC"
              fillOpacity="0.45"
            />
            <polygon
              points={RADAR_DATA_POINTS}
              fill="#62625B"
              fillOpacity="0.28"
            />
            {RADAR_AXES.map((axis) => (
              <text
                key={`radar-lbl-${axis.label}`}
                x={axis.labelX}
                y={axis.labelY}
                textAnchor={axis.anchor}
                fill="#383834"
                fontSize="11"
                fontWeight="500"
                letterSpacing="0.06em"
                fontFamily="var(--heron-font-sans)"
              >
                {axis.label}
              </text>
            ))}
            {/* Role dispatch bars stippled fills */}
            {ROLE_BARS.map((bar, idx) => (
              <g key={`rb-sh-${idx}`}>
                <rect x="652" y={bar.y} width="10" height="10" fill="#282828" />
                <rect x="670" y={bar.y + 1} width="156" height="8" fill="#E3E4D7" />
                <rect
                  x="670"
                  y={bar.y + 1}
                  width={bar.fillW}
                  height="8"
                  fill={idx === 2 ? "#383834" : `url(#${prefix}-stipple-dark)`}
                />
              </g>
            ))}
            {/* Recruitment velocity curve hatched area under graph */}
            <path
              d="M652 336 L652 324 C676 322 690 302 718 308 C744 314 762 296 792 300 C808 302 818 294 826 292 L826 336 Z"
              fill={`url(#${prefix}-hatch-45)`}
              opacity="0.75"
            />
          </g>

          {/* Lower Mechanical Control Deck */}
          {/* Overhanging lip under screen casting strong dark shadow */}
          <rect x="420" y="362" width="440" height="16" fill={`url(#${prefix}-stipple-mid)`} />
          <polygon
            points="420,378 860,378 860,404 446,404 420,378"
            fill={`url(#${prefix}-stipple-dark)`}
            opacity="0.58"
          />
          <polygon
            points="420,378 860,378 860,396 438,396"
            fill={`url(#${prefix}-hatch-45)`}
            opacity="0.7"
          />

          {/* Rotary Dial 45deg cast shadow + metallic knurled drum */}
          <ellipse cx="510" cy="458" rx="41" ry="39" fill="#282828" fillOpacity="0.28" />
          <circle cx="498" cy="446" r="40" fill={`url(#${prefix}-stipple-mid)`} />
          <circle cx="498" cy="446" r="29" fill={`url(#${prefix}-stipple-light)`} />
          <circle cx="498" cy="446" r="29" fill={`url(#${prefix}-cavity-grad)`} fillOpacity="0.14" />

          {/* 3 Vertical Fader Slots & Beveled Aluminum Caps */}
          {FADER_COLUMNS.map((fader, idx) => (
            <g key={`fd-sh-${idx}`}>
              <rect x={fader.x - 3} y="406" width="6" height="82" fill="#282828" />
              {/* Knob 45deg drop shadow */}
              <rect
                x={fader.x - 10}
                y={fader.knobY + 4}
                width="26"
                height="14"
                fill="#282828"
                fillOpacity="0.3"
              />
              {/* Knob metallic cap */}
              <rect
                x={fader.x - 13}
                y={fader.knobY}
                width="26"
                height="14"
                fill={`url(#${prefix}-stipple-light)`}
              />
              <rect x={fader.x - 13} y={fader.knobY + 6} width="26" height="2" fill="#383834" />
            </g>
          ))}

          {/* Perforated dot matrix shaded dark dots */}
          {MATRIX_DOTS.map((d, idx) => (
            <circle key={`md-sh-${idx}`} cx={d.cx} cy={d.cy} r="2.2" fill="#2E2E2A" />
          ))}

          {/* Twin Tactile Dispatch Keys with 45deg shadows */}
          {[734, 792].map((kx, idx) => (
            <g key={`dk-sh-${idx}`}>
              <rect x={kx + 4} y="468" width="46" height="22" fill="#282828" fillOpacity="0.3" />
              <rect
                x={kx}
                y="464"
                width="46"
                height="22"
                fill={idx === 1 ? `url(#${prefix}-stipple-mid)` : "#F4F4ED"}
              />
            </g>
          ))}

          {/* Heavy Recessed Bottom Chassis Plinth */}
          <rect x="420" y="506" width="440" height="42" fill={`url(#${prefix}-stipple-mid)`} />
          <polygon
            points="420,506 860,506 860,548 462,548"
            fill={`url(#${prefix}-stipple-dark)`}
            opacity="0.34"
          />

          {/* --- FOUR COMMANDING DARK-STEEL VERTICAL STRUCTURAL RAILS --- */}
          {/* Outer Left Rail */}
          <rect x="196" y="144" width="12" height="272" fill={`url(#${prefix}-rail-grad)`} />
          {/* Inner Left Master Column (projects cleanly to y=96) */}
          <rect x="404" y="96" width="16" height="452" fill={`url(#${prefix}-rail-grad)`} />
          {/* Inner Right Master Column (projects cleanly to y=96) */}
          <rect x="860" y="96" width="16" height="452" fill={`url(#${prefix}-rail-grad)`} />
          {/* Outer Right Rail */}
          <rect x="1072" y="144" width="12" height="264" fill={`url(#${prefix}-rail-grad)`} />

          {/* Ground Contact Shadow */}
          <rect x="166" y="544" width="948" height="4" fill="#282828" fillOpacity="0.22" />
        </g>
      )}

      {/* ================================================================= */}
      {/* LAYER C (SHARED 1:1): ARCHITECTURAL CAD DRAFTING LINEWORK         */}
      {/* Rendered identically in BOTH wireframe (GSAP DrawSVG) & shaded!   */}
      {/* ================================================================= */}
      <g
        stroke={primaryStroke}
        strokeLinecap="square"
        strokeLinejoin="miter"
        fill="none"
      >
        {/* === STAGE 1: Baseline & Primary Vertical Structural Columns === */}
        <line x1="112" y1="548" x2="1168" y2="548" strokeWidth="1.5" {...stageAttr(1)} />
        {/* Four vertical structural rails */}
        <rect x="196" y="144" width="12" height="272" strokeWidth="1.25" {...stageAttr(1)} />
        <rect x="404" y="96" width="16" height="452" strokeWidth="1.35" {...stageAttr(1)} />
        <rect x="860" y="96" width="16" height="452" strokeWidth="1.35" {...stageAttr(1)} />
        <rect x="1072" y="144" width="12" height="264" strokeWidth="1.25" {...stageAttr(1)} />
        {/* Outer bay top beams */}
        <line x1="208" y1="152" x2="404" y2="152" strokeWidth="1.25" {...stageAttr(1)} />
        <line x1="876" y1="152" x2="1072" y2="152" strokeWidth="1.25" {...stageAttr(1)} />
        <line x1="420" y1="114" x2="860" y2="114" strokeWidth="1.35" {...stageAttr(1)} />

        {/* === STAGE 2: Primary Chassis Frames & Display Bezel === */}
        {/* Central monitor outer & inner bezel */}
        <rect x="420" y="114" width="440" height="248" strokeWidth="1.2" {...stageAttr(2)} />
        <rect x="434" y="138" width="412" height="214" strokeWidth="1.35" {...stageAttr(2)} />
        {/* Central lower control deck & plinth */}
        <rect x="420" y="362" width="440" height="16" strokeWidth="1.2" {...stageAttr(2)} />
        <rect x="420" y="378" width="440" height="128" strokeWidth="1.2" {...stageAttr(2)} />
        <rect x="420" y="506" width="440" height="42" strokeWidth="1.25" {...stageAttr(2)} />
        {/* Left wing upper & lower housings */}
        <rect x="208" y="160" width="196" height="246" strokeWidth="1.1" {...stageAttr(2)} />
        <rect x="166" y="416" width="238" height="132" strokeWidth="1.25" {...stageAttr(2)} />
        <line x1="184" y1="416" x2="184" y2="548" strokeWidth="1.15" {...stageAttr(2)} />
        <line x1="372" y1="416" x2="372" y2="548" strokeWidth="1.15" {...stageAttr(2)} />
        {/* Right wing upper & lower housings */}
        <rect x="876" y="160" width="196" height="246" strokeWidth="1.1" {...stageAttr(2)} />
        <rect x="876" y="408" width="238" height="140" strokeWidth="1.25" {...stageAttr(2)} />
        <rect x="886" y="414" width="186" height="32" strokeWidth="1.05" {...stageAttr(2)} />

        {/* === STAGE 3: Recruitment Modules (CV Folios, Catalog, Dispatch Slip) === */}
        {/* Left: 3 Staggered Candidate Dossiers */}
        <path d="M218 374 V170 H348 V184" strokeWidth="1.05" {...stageAttr(3)} />
        <path d="M232 386 V184 H364 V200" strokeWidth="1.1" {...stageAttr(3)} />
        <rect x="248" y="200" width="138" height="196" strokeWidth="1.3" {...stageAttr(3)} />
        {/* Front Dossier CV details */}
        <rect x="264" y="216" width="44" height="48" strokeWidth="1.1" {...stageAttr(3)} />
        <circle cx="286" cy="234" r="7.5" strokeWidth="0.95" {...stageAttr(3)} />
        <path d="M272 264 C272 251 278 246 286 246 C294 246 300 251 300 264" strokeWidth="0.95" {...stageAttr(3)} />
        <line x1="318" y1="223" x2="370" y2="223" strokeWidth="1.4" {...stageAttr(3)} />
        <line x1="318" y1="234" x2="356" y2="234" strokeWidth="0.9" {...stageAttr(3)} />
        <line x1="318" y1="244" x2="366" y2="244" strokeWidth="0.9" {...stageAttr(3)} />
        <line x1="318" y1="254" x2="346" y2="254" strokeWidth="0.9" {...stageAttr(3)} />
        {/* CV experience timeline */}
        <line x1="270" y1="280" x2="270" y2="334" strokeWidth="0.95" {...stageAttr(3)} />
        {[284, 306, 328].map((cy, idx) => (
          <g key={`cv-node-${idx}`}>
            <circle cx="270" cy={cy} r="3.2" strokeWidth="1" {...stageAttr(3)} />
            <line x1="282" y1={cy - 2} x2={366 - idx * 10} y2={cy - 2} strokeWidth="1" {...stageAttr(3)} />
            <line x1="282" y1={cy + 5} x2={346 - idx * 8} y2={cy + 5} strokeWidth="0.8" {...stageAttr(3)} />
          </g>
        ))}
        {/* Verified academic octagon seal */}
        <polygon
          points="281,346 291,346 298,353 298,363 291,370 281,370 274,363 274,353"
          strokeWidth="1.05"
          {...stageAttr(3)}
        />
        <line x1="312" y1="354" x2="368" y2="354" strokeWidth="0.9" {...stageAttr(3)} />
        <line x1="312" y1="364" x2="352" y2="364" strokeWidth="0.9" {...stageAttr(3)} />

        {/* Lower-left stepped paper dossier stack */}
        {DOSSIER_TRAY_TIERS.map((tier) => (
          <line
            key={`tier-ln-${tier.idx}`}
            x1="184"
            y1={tier.y}
            x2="372"
            y2={tier.y}
            strokeWidth="1.05"
            {...stageAttr(3)}
          />
        ))}

        {/* Right: Open Folder Tabs (strictly separated right-trapezoids) & 3 Employer Directory Drawers */}
        {FOLDER_TABS.map((tab, idx) => (
          <path
            key={`tab-ln-${idx}`}
            d={`M${tab.xLeft} 204 V${tab.yTop} H${tab.xTopRight} L${tab.xBotRight} 204`}
            strokeWidth="1.05"
            {...stageAttr(3)}
          />
        ))}
        {[204, 268, 332].map((dy, idx) => (
          <g key={`drw-ln-${idx}`}>
            <rect x="888" y={dy} width="176" height="56" strokeWidth="1.15" {...stageAttr(3)} />
            <rect x="932" y={dy + 10} width="88" height="18" strokeWidth="0.95" {...stageAttr(3)} />
            <line x1="944" y1={dy + 19} x2="1008" y2={dy + 19} strokeWidth="0.85" {...stageAttr(3)} />
            <rect x="948" y={dy + 34} width="56" height="8" strokeWidth="1.05" {...stageAttr(3)} />
          </g>
        ))}

        {/* Lower-right Offer Dispatch Slot & Ejecting Slip */}
        <rect x="902" y="432" width="152" height="9" strokeWidth="1.1" {...stageAttr(3)} />
        <rect x="916" y="438" width="124" height="94" strokeWidth="1.25" {...stageAttr(3)} />
        <rect x="932" y="454" width="26" height="12" strokeWidth="1" {...stageAttr(3)} />
        <line x1="966" y1="457" x2="1024" y2="457" strokeWidth="1" {...stageAttr(3)} />
        <line x1="966" y1="464" x2="1008" y2="464" strokeWidth="0.85" {...stageAttr(3)} />
        <line x1="932" y1="478" x2="1024" y2="478" strokeWidth="0.9" {...stageAttr(3)} />
        <line x1="932" y1="487" x2="1012" y2="487" strokeWidth="0.85" {...stageAttr(3)} />
        <line x1="932" y1="496" x2="994" y2="496" strokeWidth="0.85" {...stageAttr(3)} />

        {/* === STAGE 4: Central Monitor Telemetry & Tactile Controls === */}
        {/* Monitor top bar */}
        <rect x="448" y="154" width="384" height="18" strokeWidth="0.95" {...stageAttr(4)} />
        <line x1="636" y1="172" x2="636" y2="342" strokeWidth="0.9" stroke={fineStroke} {...stageAttr(4)} />
        {/* Clean 5-Axis Pentagonal Competence Radar Web & Data Area */}
        {RADAR_WEB_RINGS.map((ring, idx) => (
          <polygon
            key={`radar-ring-${idx}`}
            points={ring.points}
            stroke={isShaded ? "#9D9D95" : fineStroke}
            strokeWidth={idx === 0 ? "1.05" : "0.75"}
            {...stageAttr(4)}
          />
        ))}
        {RADAR_AXES.map((axis, idx) => (
          <line
            key={`radar-spoke-${idx}`}
            x1={RADAR_CX}
            y1={RADAR_CY}
            x2={axis.outerX}
            y2={axis.outerY}
            stroke={isShaded ? "#AEAEA6" : fineStroke}
            strokeWidth="0.75"
            {...stageAttr(4)}
          />
        ))}
        {/* Highlighted competence area polygon strictly anchored on the 5 axes */}
        <polygon
          points={RADAR_DATA_POINTS}
          stroke={primaryStroke}
          strokeWidth="1.8"
          {...stageAttr(4)}
        />
        {/* Crisp vertex nodes at each axis intersection */}
        {RADAR_AXES.map((axis, idx) => (
          <circle
            key={`radar-node-${idx}`}
            cx={axis.dataX}
            cy={axis.dataY}
            r="3"
            fill={isShaded ? "#282828" : "none"}
            stroke={isShaded ? "#F4F4ED" : primaryStroke}
            strokeWidth={isShaded ? "1.2" : "1.1"}
            {...stageAttr(4)}
          />
        ))}
        {/* Live role dispatch bars */}
        {ROLE_BARS.map((bar, idx) => (
          <g key={`rb-ln-${idx}`}>
            <rect x="652" y={bar.y} width="10" height="10" strokeWidth="1" {...stageAttr(4)} />
            <rect x="670" y={bar.y + 1} width="156" height="8" strokeWidth="0.85" {...stageAttr(4)} />
            <line
              x1={670 + bar.fillW}
              y1={bar.y + 1}
              x2={670 + bar.fillW}
              y2={bar.y + 9}
              strokeWidth="1.05"
              {...stageAttr(4)}
            />
          </g>
        ))}
        {/* Recruitment trend curve */}
        <line x1="652" y1="336" x2="826" y2="336" strokeWidth="0.9" {...stageAttr(4)} />
        <path
          d="M652 324 C676 322 690 302 718 308 C744 314 762 296 792 300 C808 302 818 294 826 292"
          strokeWidth="1.3"
          {...stageAttr(4)}
        />

        {/* Lower Deck: Rotary Tuning Dial */}
        <circle cx="498" cy="446" r="40" strokeWidth="1.25" {...stageAttr(4)} />
        <circle cx="498" cy="446" r="29" strokeWidth="1" {...stageAttr(4)} />
        <line x1="498" y1="446" x2="518" y2="426" strokeWidth="1.4" {...stageAttr(4)} />

        {/* Lower Deck: 3 Vertical Calibration Faders */}
        {FADER_COLUMNS.map((fader, idx) => (
          <g key={`fd-ln-${idx}`}>
            <rect x={fader.x - 3} y="406" width="6" height="82" strokeWidth="0.95" {...stageAttr(4)} />
            <rect x={fader.x - 13} y={fader.knobY} width="26" height="14" strokeWidth="1.15" {...stageAttr(4)} />
          </g>
        ))}

        {/* Lower Deck: Twin Tactile Dispatch Keys */}
        <rect x="734" y="464" width="46" height="22" strokeWidth="1.15" {...stageAttr(4)} />
        <rect x="792" y="464" width="46" height="22" strokeWidth="1.15" {...stageAttr(4)} />

        {/* === STAGE 5: Fine Vernier Ticks, Barcode, Perforation & Bolts === */}
        {/* Ground baseline graduation ticks */}
        {BASELINE_TICKS.map((tx, idx) => (
          <line
            key={`bt-${idx}`}
            x1={tx}
            y1="548"
            x2={tx}
            y2={idx % 4 === 0 ? "556" : "552"}
            strokeWidth="0.8"
            stroke={fineStroke}
            {...stageAttr(5)}
          />
        ))}
        {/* Dial radial ticks */}
        {DIAL_TICKS.map((t, idx) => (
          <line
            key={`dt-${idx}`}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            strokeWidth="0.9"
            {...stageAttr(5)}
          />
        ))}
        {/* Perforated acoustic matrix dots (wireframe outlines only when wireframe) */}
        {!isShaded &&
          MATRIX_DOTS.map((d, idx) => (
            <circle
              key={`md-wf-${idx}`}
              cx={d.cx}
              cy={d.cy}
              r="2.2"
              strokeWidth="0.85"
              {...stageAttr(5)}
            />
          ))}
        {/* Dispatch slip barcode lines & perforation ticks */}
        {BARCODE_LINES.map((b, idx) => (
          <line
            key={`bc-${idx}`}
            x1={b.x}
            y1="506"
            x2={b.x}
            y2="520"
            strokeWidth={b.heavy ? "1.35" : "0.75"}
            {...stageAttr(5)}
          />
        ))}
        {/* Perforated tear-off ticks at bottom of dispatch slip */}
        {Array.from({ length: 16 }, (_, idx) => (
          <line
            key={`perf-${idx}`}
            x1={920 + idx * 7.5}
            y1="526"
            x2={923.5 + idx * 7.5}
            y2="526"
            strokeWidth="0.85"
            {...stageAttr(5)}
          />
        ))}
        {/* Chassis structural rivets / precision alignment crosshairs */}
        {[438, 842].map((bx, idx) => (
          <circle key={`bolt-${idx}`} cx={bx} cy="527" r="4" strokeWidth="0.95" {...stageAttr(5)} />
        ))}
        <line x1="484" y1="527" x2="796" y2="527" strokeWidth="0.85" {...stageAttr(5)} />
      </g>
    </svg>
  );
}
