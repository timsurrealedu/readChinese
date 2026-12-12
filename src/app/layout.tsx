import type { Metadata } from "next";
import { DM_Sans, Newsreader } from "next/font/google";
import Link from "next/link";
import { ThemeSwitcherButton, TimmyHeaderNav, TimmyRuntime } from "@/components/timmy-runtime";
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
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${newsreader.variable} ${dmSans.variable} h-full antialiased`}
    >
      <body className="min-h-[100dvh] flex flex-col overflow-x-hidden">
        <TimmyRuntime />
        <header
          className="timmy-frosted-glass sticky top-0"
          style={{
            zIndex: "var(--z-sticky)",
            borderTop: 0,
            borderInline: 0,
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
            <div className="flex items-center justify-between gap-3 w-full sm:w-auto">
              <Link
                href="/"
                className="flex items-center gap-2.5 group shrink-0"
                style={{ color: "var(--fg-0)" }}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ color: "var(--accent)" }}
                >
                  <path
                    d="M7.5 13.5a4.5 4.5 0 0 1 9 0Z"
                    fill="currentColor"
                    fillOpacity="0.18"
                    stroke="none"
                  />
                  <circle cx="12" cy="12" r="8.5" />
                  <path d="M5.5 13.5h13" />
                  <path d="M8.2 13.5a3.8 3.8 0 0 1 7.6 0" />
                </svg>
                <span className="font-display text-xl font-medium tracking-tight group-hover:opacity-75 transition-opacity">
                  readChinese
                </span>
                <span
                  className="font-hanzi text-xs"
                  style={{ color: "var(--fg-2)" }}
                >
                  读中文
                </span>
              </Link>

              <div className="sm:hidden">
                <ThemeSwitcherButton />
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto min-w-0">
              <TimmyHeaderNav dueBadge={<DueBadge />} />
              <div className="hidden sm:block shrink-0">
                <ThemeSwitcherButton />
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 flex flex-col min-w-0">{children}</div>
      </body>
    </html>
  );
}
