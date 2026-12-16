"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const ROUTE_ORDER = ["/", "/library", "/vocab", "/review", "/settings"];

let lastIndex: number | null = null;

function routeIndex(pathname: string): number {
  if (pathname === "/") return 0;
  const idx = ROUTE_ORDER.findIndex(
    (p, i) => i > 0 && (pathname === p || pathname.startsWith(`${p}/`))
  );
  return idx;
}

export default function AppTemplate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const idx = routeIndex(pathname);
    const prev = lastIndex;
    lastIndex = idx;

    if (prev === null || prev === idx || pathname.startsWith("/read/")) return;

    const el = ref.current;
    if (!el || typeof el.animate !== "function") return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      el.animate([{ opacity: 0.45 }, { opacity: 1 }], {
        duration: 140,
        easing: "ease-out",
      });
      return;
    }

    const dir = prev === -1 || (idx >= 0 && prev >= 0 && idx < prev) ? -1 : 1;
    el.animate(
      [
        { opacity: 0.55, transform: `translate3d(${dir * 14}px, 0, 0)` },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ],
      {
        duration: 220,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      }
    );
  }, [pathname]);

  return (
    <div className="flex-1 flex flex-col min-w-0 overflow-x-clip">
      <div ref={ref} className="flex-1 flex flex-col min-w-0">
        {children}
      </div>
    </div>
  );
}
