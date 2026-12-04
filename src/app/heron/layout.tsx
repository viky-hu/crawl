import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "南开校招 | 校园招聘信息与行情推送台",
  description: "南开大学校园招聘信息浏览、行情统计、待投清单与本地采集更新。",
};

export default function HeronLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
