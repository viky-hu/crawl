export interface NavItemConfig {
  label: string;
  href: string;
  isAccent?: boolean;
}

export interface SpecEntryConfig {
  label: string;
  lines: string[];
}

export interface BootLogLine {
  code: string;
  text: string;
  threshold: number;
}

export interface SignalHotspotConfig {
  id: string;
  code: string;
  title: string;
  detail: string;
  metric: string;
  /** Position inside the 1280x640 artwork viewBox expressed in percentages */
  xPercent: number;
  yPercent: number;
  align: "left" | "right";
}

/**
 * Strictly matched to the 4 primary navigation modules in d:\crawl's AppShell:
 * 行情洞察 (/insights), 待投清单 (/shortlist), 采集工坊 (/pipeline), 校招推送 (/jobs).
 */
export const HERON_NAV_ITEMS: NavItemConfig[] = [
  { label: "行情洞察", href: "/insights" },
  { label: "待投清单", href: "/shortlist" },
  { label: "采集工坊", href: "/pipeline" },
  { label: "校招推送", href: "/jobs", isAccent: true },
];

export const PRELOADER_STATEMENT_LINES = [
  "南开大学",
  "校园招聘信息",
  "实时汇聚与",
  "行情分析系统",
];

export const PRELOADER_SPEC_TITLE = "欢迎进入南开校招";

export const PRELOADER_SPECS: SpecEntryConfig[] = [
  {
    label: "系统定位",
    lines: ["校园招聘信息浏览与行情统计"],
  },
  {
    label: "公开来源",
    lines: ["南开大学就业信息网公开招聘页"],
  },
  {
    label: "核心版块",
    lines: ["校招推送 · 行情洞察 · 待投清单 · 采集工坊"],
  },
  {
    label: "学校坐标",
    lines: ["天津市南开区卫津路 94 号"],
  },
];

export const PRELOADER_BOOT_LOGS: BootLogLine[] = [
  { code: "01", text: "初始化校招索引引擎", threshold: 8 },
  { code: "02", text: "连接南开公开招聘信源", threshold: 22 },
  { code: "03", text: "同步最新校园招聘岗位", threshold: 36 },
  { code: "04", text: "规范薪资与学历核心字段", threshold: 50 },
  { code: "05", text: "完整保留原始技能与福利", threshold: 64 },
  { code: "06", text: "生成企业与城市行情统计", threshold: 78 },
  { code: "07", text: "载入本地待投清单状态", threshold: 90 },
  { code: "08", text: "就绪 · 展开校招主界面", threshold: 98 },
];

export const HERO_HEADLINE_LINES = [
  "专为南开学子打造的",
  "校园招聘情报与推送台",
];

export const HERO_MARQUEE_ITEMS = [
  { id: "official", label: "官方公开信源", icon: "clock" as const },
  { id: "verbatim", label: "原文完整保留", icon: "compass" as const },
  { id: "insights", label: "行情实时统计", icon: "hex" as const },
  { id: "shortlist", label: "本地待投追踪", icon: "clock" as const },
];

export const SIGNAL_HOTSPOTS: SignalHotspotConfig[] = [
  {
    id: "sig-dossier",
    code: "信号 01 · 官方直采",
    title: "招聘要求原文留存",
    detail: "直采南开就业信息网公开招聘页，技能要求与福利待遇均保留原文不做推断。",
    metric: "串行合规采集 · 原始留存",
    xPercent: 22.34,
    yPercent: 55.94,
    align: "left",
  },
  {
    id: "sig-dispatch",
    code: "信号 02 · 多维索引",
    title: "岗位行情与待投管理",
    detail: "自动规范学历、城市与薪资字段，联动行情洞察图表与个人待投清单。",
    metric: "四大版块 · 一键直达",
    xPercent: 67.81,
    yPercent: 57.81,
    align: "right",
  },
];

/**
 * Master timing parameters modeled on Heron AI's verified entrance choreography.
 */
export const TIMING = {
  /** Initial blank architectural border hold */
  initialHold: 0.28,
  /** Preloader wireframe draw + progress bar sweep 0% -> 100% */
  preloadDuration: 3.35,
  /** Brief beat at 100% before the center split */
  preSplitBeat: 0.24,
  /** Horizontal center line splits into two and peels the 8-point polygon slit open */
  splitDuration: 1.08,
  /** Clean framed architectural pause between top & bottom hairlines */
  framedBeat: 0.16,
  /** Step 3a: vertical dividers + accent arrows */
  chromeStagger: 0.06,
  /** Step 3b/3c: SplitText H1 & subtitle upward mask reveals */
  headlineDuration: 0.78,
  subtitleDuration: 0.68,
} as const;
