"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";

export interface TargetChar {
  char: string;
  rank: number;
  pinyin: string | null;
}

export interface SeenChar {
  char: string;
  exposures: number;
}

interface TimmyWindow {
  TimmyUI?: {
    swap?: (
      mutateFn: () => void,
      opts?: { dir?: "forward" | "back"; trigger?: HTMLElement | null; stage?: HTMLElement | null }
    ) => void;
    confirm?: (el: HTMLElement) => void;
    shake?: (el: HTMLElement) => void;
  };
}

export default function CharacterDeck({
  targets,
  autoKnown,
  goal,
}: {
  targets: TargetChar[];
  autoKnown: SeenChar[];
  goal: number;
}) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<"next" | "seen">("next");
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const hasSeen = autoKnown.length > 0;
  const activeTab = hasSeen ? tab : "next";

  function switchTab(next: "next" | "seen", trigger: HTMLElement) {
    if (next === activeTab) return;
    const dir = next === "seen" ? "forward" : "back";
    const timmy = (window as unknown as TimmyWindow).TimmyUI;
    if (timmy?.swap) {
      timmy.swap(() => flushSync(() => setTab(next)), {
        dir,
        trigger,
        stage: panelRef.current,
      });
    } else {
      setTab(next);
    }
  }

  async function markKnown(char: string, btn: HTMLButtonElement) {
    if (busy[char]) return;
    setError(null);
    setBusy((prev) => ({ ...prev, [char]: true }));
    setMarked((prev) => ({ ...prev, [char]: true }));
    const timmy = (window as unknown as TimmyWindow).TimmyUI;
    timmy?.confirm?.(btn);

    try {
      const res = await fetch("/api/progress/known", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ char, known: true }),
      });
      if (!res.ok) throw new Error("Failed");
      router.refresh();
    } catch {
      setMarked((prev) => ({ ...prev, [char]: false }));
      timmy?.shake?.(btn);
      setError("Could not save. Tap to try again.");
    } finally {
      setBusy((prev) => ({ ...prev, [char]: false }));
    }
  }

  const items =
    activeTab === "seen"
      ? autoKnown.map((c) => ({
          char: c.char,
          sub: `${c.exposures}x`,
        }))
      : targets.map((t) => {
          const rawPinyin = t.pinyin?.split("/")[0]?.trim() ?? "";
          const hasPinyin = rawPinyin.length > 0 && !/^[0-9.]+$/.test(rawPinyin);
          return {
            char: t.char,
            sub: hasPinyin ? rawPinyin : `#${t.rank}`,
          };
        });

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        {hasSeen ? (
          <div role="tablist" aria-label="Character lists" className="timmy-pill-dock">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "next"}
              onClick={(e) => switchTab("next", e.currentTarget)}
              className="timmy-pill-tab text-xs sm:text-sm px-3.5"
            >
              Up next
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "seen"}
              onClick={(e) => switchTab("seen", e.currentTarget)}
              className="timmy-pill-tab text-xs sm:text-sm px-3.5"
            >
              <span>Seen 5+</span>
              <span className="tabular-nums text-xs" style={{ color: "var(--fg-2)" }}>
                {autoKnown.length}
              </span>
            </button>
          </div>
        ) : (
          <h2 className="text-sm font-semibold" style={{ color: "var(--fg-0)" }}>
            Up next
          </h2>
        )}
      </div>

      {error && (
        <p role="alert" className="timmy-alert-err text-xs">
          {error}
        </p>
      )}

      <div ref={panelRef}>
        {activeTab === "next" && items.length === 0 ? (
          <div className="timmy-alert flex items-center gap-2.5">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{ color: "var(--status-ok)" }}
            >
              <circle cx="12" cy="12" r="8.25" fill="currentColor" fillOpacity="0.18" />
              <path d="M8.75 12.25l2.25 2.25 4.5-4.75" />
            </svg>
            <span>Top {goal} complete</span>
          </div>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
            {items.map((item) => {
              const isMarked = Boolean(marked[item.char]);
              const isBusy = Boolean(busy[item.char]);
              return (
                <li key={item.char} className="min-w-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    data-marked={isMarked ? "true" : undefined}
                    onClick={(e) => markKnown(item.char, e.currentTarget)}
                    aria-label={`Mark ${item.char} as known`}
                    className="home-char-tile timmy-card-interactive w-full px-3 py-2 text-left cursor-pointer disabled:opacity-50"
                  >
                    <span className="timmy-card-surface flex items-center justify-between gap-2 w-full min-w-0">
                      <span className="min-w-0 flex-1">
                        <span className="font-hanzi text-xl leading-tight block truncate">
                          {item.char}
                        </span>
                        <span
                          className="text-xs leading-tight truncate block tabular-nums"
                          style={{ color: "var(--fg-2)" }}
                        >
                          {item.sub}
                        </span>
                      </span>
                      <span
                        className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full"
                        style={{
                          color: isMarked ? "var(--accent)" : "var(--fg-2)",
                        }}
                        aria-hidden="true"
                      >
                        {isMarked ? (
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.75"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="12" cy="12" r="8.25" fill="currentColor" fillOpacity="0.18" />
                            <path d="M8.75 12.25l2.25 2.25 4.5-4.75" />
                          </svg>
                        ) : (
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.75"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M12 6.5v11" />
                            <path d="M6.5 12h11" />
                          </svg>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
