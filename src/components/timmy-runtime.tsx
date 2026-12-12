"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/library", label: "Library" },
  { href: "/vocab", label: "Vocabulary" },
  { href: "/review", label: "Review", hasDueBadge: true },
  { href: "/settings", label: "Settings" },
];

const THEMES = [
  { id: "morning-fjord", label: "Morning Fjord", swatch: "#edf3f2", dot: "#185d78" },
  { id: "apricot-sun", label: "Apricot Sun", swatch: "#fbe4cc", dot: "#a83238" },
  { id: "sage-pavilion", label: "Sage Pavilion", swatch: "#eaf0ea", dot: "#964228" },
  { id: "velvet-orbit", label: "Velvet Orbit", swatch: "#161b22", dot: "#d9a464" },
  { id: "cassette-lounge", label: "Cassette Lounge", swatch: "#1b1724", dot: "#8dc2b3" },
];

export function TimmyRuntime() {
  useEffect(() => {
    // @ts-expect-error IIFE runtime script initializes window.TimmyUI
    void import("../styles/timmy-ui.js");
  }, []);
  return null;
}

export function TimmyHeaderNav({ dueBadge }: { dueBadge: React.ReactNode }) {
  const pathname = usePathname();
  const [activeTheme, setActiveTheme] = useState<string>("morning-fjord");

  useEffect(() => {
    const sync = () => {
      const current = document.documentElement.getAttribute("data-theme");
      if (current) {
        setActiveTheme(current);
      } else {
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        setActiveTheme(prefersDark ? "velvet-orbit" : "morning-fjord");
      }
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => obs.disconnect();
  }, []);

  function cycleTheme(e: React.MouseEvent<HTMLButtonElement>) {
    const idx = THEMES.findIndex((t) => t.id === activeTheme);
    const next = THEMES[(idx + 1) % THEMES.length];
    const timmy = (window as unknown as { TimmyUI?: { setTheme: (id: string, el: HTMLElement) => void } }).TimmyUI;
    if (timmy?.setTheme) {
      timmy.setTheme(next.id, e.currentTarget);
    } else {
      document.documentElement.setAttribute("data-theme", next.id);
    }
    setActiveTheme(next.id);
  }

  const currentThemeObj = THEMES.find((t) => t.id === activeTheme) ?? THEMES[0];

  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      <nav
        aria-label="Primary navigation"
        className="timmy-pill-dock overflow-x-auto max-w-full"
      >
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className="timmy-pill-tab"
            >
              <span>{item.label}</span>
              {item.hasDueBadge ? dueBadge : null}
            </Link>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={cycleTheme}
        title={`Theme: ${currentThemeObj.label} (click to switch)`}
        aria-label={`Switch theme, current is ${currentThemeObj.label}`}
        className="timmy-btn timmy-btn-ghost timmy-btn-sm shrink-0"
        style={{
          backgroundColor: "var(--glass-well)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        <span
          className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
          style={{
            backgroundColor: currentThemeObj.dot,
            boxShadow: "0 0 0 2px var(--bg-elevated)",
          }}
          aria-hidden="true"
        />
        <span className="hidden sm:inline text-xs font-medium" style={{ color: "var(--fg-1)" }}>
          {currentThemeObj.label}
        </span>
      </button>
    </div>
  );
}
