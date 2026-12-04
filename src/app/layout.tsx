import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { NavigationProvider } from "@/components/navigation/navigation-context";
import { AppShell } from "@/components/shell/AppShell";
import "./globals.css";

const googleSans = localFont({
  src: "./fonts/GoogleSans-Variable.woff2",
  variable: "--font-google-sans",
  weight: "400 700",
  display: "swap",
});

export const metadata: Metadata = {
  title: "南开校招 | 校园招聘信息与行情推送台",
  description: "南开大学校园招聘信息浏览、行情统计、待投清单与本地采集更新。",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" className={googleSans.variable}>
      <body>
        <NavigationProvider>
          <AppShell>{children}</AppShell>
        </NavigationProvider>
      </body>
    </html>
  );
}
