"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/library", label: "Library" },
  { href: "/vocab", label: "Vocab" },
  { href: "/review", label: "Review", hasDueBadge: true },
  { href: "/settings", label: "Settings" },
];

const THEMES = [
  { id: "morning-fjord", label: "Morning Fjord", dot: "#185d78" },
  { id: "apricot-sun", label: "Apricot Sun", dot: "#a83238" },
  { id: "sage-pavilion", label: "Sage Pavilion", dot: "#964228" },
  { id: "velvet-orbit", label: "Velvet Orbit", dot: "#d9a464" },
  { id: "cassette-lounge", label: "Cassette Lounge", dot: "#8dc2b3" },
];

export function TimmyRuntime() {
  useEffect(() => {
    // @ts-expect-error IIFE runtime script initializes window.TimmyUI
    void import("../styles/timmy-ui.js");
  }, []);
  return null;
}

export function ThemeSwitcherButton() {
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
    <button
      type="button"
      onClick={cycleTheme}
      title={`Theme: ${currentThemeObj.label} (click to switch)`}
      aria-label={`Switch theme, current is ${currentThemeObj.label}`}
      className="timmy-btn timmy-btn-ghost timmy-btn-sm shrink-0"
      style={{
        backgroundColor: "var(--glass-well)",
        border: "1px solid var(--border-subtle)",
        minHeight: "36px",
        paddingInline: "0.625rem",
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
      <span className="text-xs font-medium" style={{ color: "var(--fg-1)" }}>
        {currentThemeObj.label}
      </span>
    </button>
  );
}

export function TimmyHeaderNav({ dueBadge }: { dueBadge: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary navigation"
      className="timmy-pill-dock w-full sm:w-auto justify-between sm:justify-start overflow-x-auto no-scrollbar"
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
            className="timmy-pill-tab text-xs sm:text-sm px-2.5 sm:px-3.5"
          >
            <span>{item.label}</span>
            {item.hasDueBadge ? dueBadge : null}
          </Link>
        );
      })}
    </nav>
  );
}
