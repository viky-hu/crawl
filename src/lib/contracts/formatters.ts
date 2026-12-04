import type { HeadcountKind } from "./types";

export function formatSalaryRaw(salaryRaw: string | null | undefined): {
  text: string;
  isMissing: boolean;
} {
  const cleaned = salaryRaw?.replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return { text: "未标示薪资", isMissing: true };
  }
  return { text: cleaned, isMissing: false };
}

export function formatHeadcount(
  headcountRaw: string | null | undefined,
  headcountValue: number | null | undefined,
  headcountKind: HeadcountKind
): {
  text: string;
  note?: string;
  isUncertain: boolean;
} {
  if (headcountKind === "number" && typeof headcountValue === "number") {
    return {
      text: `${headcountValue} 人`,
      isUncertain: false,
    };
  }
  if (headcountKind === "unlimited") {
    return {
      text: headcountRaw?.trim() || "人数不限",
      isUncertain: false,
    };
  }
  if (headcountKind === "unparsed") {
    return {
      text: headcountRaw?.trim() || "未解析",
      note: "原文未转整数",
      isUncertain: true,
    };
  }
  return {
    text: "未提供",
    isUncertain: false,
  };
}

export function formatDateGroupLabel(publishedDate: string | null): {
  key: string;
  dateLabel: string;
  weekday: string;
} {
  if (!publishedDate) {
    return {
      key: "unknown",
      dateLabel: "日期未提供",
      weekday: "",
    };
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(publishedDate);
  if (!match) {
    return {
      key: publishedDate,
      dateLabel: publishedDate,
      weekday: "",
    };
  }
  const dateObj = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  );
  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return {
    key: publishedDate,
    dateLabel: publishedDate,
    weekday: weekdays[dateObj.getDay()] ?? "",
  };
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  if (match) return `${match[1]} ${match[2]}`;
  return iso.slice(0, 16).replace("T", " ");
}

export const QUALITY_FLAG_LABELS: Record<string, { label: string; detail: string }> = {
  headcount_unparsed: {
    label: "人数原文未规范",
    detail: "源站人数非常规整数，已保留原文",
  },
  published_date_invalid: {
    label: "发布日期异常",
    detail: "源站日期无法解析为有效日历，规范日期已留空",
  },
  address_looks_like_url: {
    label: "地址待核验",
    detail: "企业地址栏原文为网址",
  },
};

export function describeQualityFlag(flag: string): { label: string; detail: string } {
  return (
    QUALITY_FLAG_LABELS[flag] ?? {
      label: flag,
      detail: "待核验字段",
    }
  );
}
