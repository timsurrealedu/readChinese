"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconBook,
  IconCards,
  IconDaybook,
  IconFaders,
  IconHorizon,
} from "./solace-icons";

interface DockHTMLElement extends HTMLElement {
  _timmyDock?: {
    previewTo?: (el: HTMLElement) => void;
  };
}

const NAV_ITEMS = [
  { href: "/", label: "Home", Icon: IconHorizon },
  { href: "/library", label: "Library", Icon: IconBook },
  { href: "/vocab", label: "Vocab", Icon: IconDaybook },
  { href: "/review", label: "Review", hasDueBadge: true, Icon: IconCards },
  { href: "/settings", label: "Settings", Icon: IconFaders },
];

export const THEMES = [
  { id: "morning-fjord", label: "Morning Fjord", canvas: "#edf3f2", dot: "#185d78" },
  { id: "apricot-sun", label: "Apricot Sun", canvas: "#fbe4cc", dot: "#a83238" },
  { id: "sage-pavilion", label: "Sage Pavilion", canvas: "#eaf0ea", dot: "#964228" },
  { id: "velvet-orbit", label: "Velvet Orbit", canvas: "#161b22", dot: "#d9a464" },
  { id: "cassette-lounge", label: "Cassette Lounge", canvas: "#1b1724", dot: "#8dc2b3" },
];

function syncThemeMeta() {
  const attr = document.documentElement.getAttribute("data-theme");
  const id =
    attr ||
    (window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "velvet-orbit"
      : "morning-fjord");
  const theme = THEMES.find((t) => t.id === id);
  if (!theme) return;
  let meta = document.querySelector('meta[name="theme-color"]:not([media])');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", theme.canvas);
}

export function TimmyRuntime() {
  useEffect(() => {
    // @ts-expect-error IIFE runtime script initializes window.TimmyUI
    void import("../styles/timmy-ui.js").then(() => {
      syncThemeMeta();
      window.dispatchEvent(new Event("timmy-ui-ready"));
    });

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {});
    }

    syncThemeMeta();
    const obs = new MutationObserver(syncThemeMeta);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => obs.disconnect();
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

  function cycleTheme() {
    const idx = THEMES.findIndex((t) => t.id === activeTheme);
    const next = THEMES[(idx + 1) % THEMES.length];
    const timmy = (window as unknown as { TimmyUI?: { setTheme: (id: string, el?: HTMLElement | null) => void } }).TimmyUI;
    if (timmy?.setTheme) {
      timmy.setTheme(next.id);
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
      className="timmy-btn timmy-btn-ghost shrink-0 w-11 md:w-auto md:min-w-[9.5rem] px-0 md:px-3 min-h-[44px] min-w-[44px]"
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
      <span className="hidden md:inline text-xs font-medium" style={{ color: "var(--fg-1)" }}>
        {currentThemeObj.label}
      </span>
    </button>
  );
}

function previewDockTo(el: HTMLElement) {
  const dock = el.closest("[data-timmy-dock], .timmy-pill-dock") as DockHTMLElement | null;
  dock?._timmyDock?.previewTo?.(el);
}

export function TimmyHeaderNav({ dueBadge }: { dueBadge: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary navigation"
      className="timmy-pill-dock timmy-header-nav justify-start overflow-x-clip"
    >
      {NAV_ITEMS.map(({ href, label, hasDueBadge, Icon }) => {
        const isActive =
          href === "/"
            ? pathname === "/"
            : pathname === href ||
              pathname.startsWith(`${href}/`) ||
              (href === "/library" && pathname.startsWith("/read/"));
        return (
          <Link
            key={href}
            href={href}
            data-no-nav="true"
            aria-current={isActive ? "page" : undefined}
            onClick={(e) => previewDockTo(e.currentTarget)}
            className="timmy-pill-tab justify-center text-sm px-2.5"
          >
            <Icon size={15} />
            <span>{label}</span>
            {hasDueBadge ? dueBadge : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function TimmyBottomNav({ dueBadge }: { dueBadge: React.ReactNode }) {
  const pathname = usePathname();
  const isReaderRoute = pathname.startsWith("/read/");

  return (
    <nav
      aria-label="Mobile navigation"
      className="timmy-bottom-nav"
      data-timmy-dock="true"
      data-nav-hidden={isReaderRoute ? "true" : undefined}
      aria-hidden={isReaderRoute || undefined}
      inert={isReaderRoute}
    >
      {NAV_ITEMS.map(({ href, label, hasDueBadge, Icon }) => {
        const isActive =
          href === "/"
            ? pathname === "/"
            : pathname === href ||
              pathname.startsWith(`${href}/`) ||
              (href === "/library" && isReaderRoute);
        return (
          <Link
            key={href}
            href={href}
            data-no-nav="true"
            tabIndex={isReaderRoute ? -1 : undefined}
            aria-current={isActive ? "page" : undefined}
            onClick={(e) => previewDockTo(e.currentTarget)}
            className={isActive ? "timmy-bottom-nav-item is-active" : "timmy-bottom-nav-item"}
          >
            <span className="relative inline-flex items-center justify-center">
              <Icon size={18} />
              {hasDueBadge ? (
                <span className="absolute -top-1.5 -right-3">{dueBadge}</span>
              ) : null}
            </span>
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
