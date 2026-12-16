import type { Metadata, Viewport } from "next";
import { DM_Sans, Newsreader } from "next/font/google";
import Link from "next/link";
import { IconHorizon } from "@/components/solace-icons";
import {
  ThemeSwitcherButton,
  TimmyBottomNav,
  TimmyHeaderNav,
  TimmyRuntime,
} from "@/components/timmy-runtime";
import DueBadge from "./due-badge";
import "./globals.css";

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  weight: ["400", "500"],
  style: ["normal", "italic"],
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: {
    default: "readChinese",
    template: "%s - readChinese",
  },
  description: "Learn Mandarin by reading real text with pinyin, audio, and tap-to-define",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "readChinese",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf3f2" },
    { media: "(prefers-color-scheme: dark)", color: "#161b22" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-timmy-spa="true"
      suppressHydrationWarning
      className={`${newsreader.variable} ${dmSans.variable} antialiased`}
    >
      <body className="min-h-[100dvh] flex flex-col overflow-x-clip">
        <TimmyRuntime />
        <header className="timmy-navbar app-navbar" data-auto-hide="true">
          <Link
            href="/"
            className="flex items-center gap-2.5 min-h-[44px] group shrink-0"
            style={{ color: "var(--fg-0)" }}
          >
            <IconHorizon size={22} style={{ color: "var(--accent)" }} />
            <span className="font-display text-xl font-medium tracking-tight group-hover:opacity-75 transition-opacity">
              readChinese
            </span>
            <span
              className="hidden md:inline font-hanzi text-xs"
              style={{ color: "var(--fg-2)" }}
            >
              读中文
            </span>
          </Link>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="hidden md:flex items-center min-w-0">
              <TimmyHeaderNav dueBadge={<DueBadge />} />
            </div>
            <ThemeSwitcherButton />
          </div>
        </header>

        <div className="flex-1 flex flex-col min-w-0 has-bottom-nav">{children}</div>
        <TimmyBottomNav dueBadge={<DueBadge />} />
      </body>
    </html>
  );
}
