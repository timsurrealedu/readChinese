"use client";

import { useState } from "react";
import Link from "next/link";
import type { LookupResult } from "@/lib/cedict";

export interface ReviewCard {
  word: string;
  pinyin: string | null;
  sentence: string | null;
}

export default function ReviewSession({ cards }: { cards: ReviewCard[] }) {
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [defs, setDefs] = useState<string[] | null>(null);
  const [loadingDefs, setLoadingDefs] = useState(false);
  const [goodCount, setGoodCount] = useState(0);
  const [againCount, setAgainCount] = useState(0);
  const [done, setDone] = useState(false);

  const card = cards[idx];
  const total = cards.length;

  async function reveal() {
    setRevealed(true);
    setLoadingDefs(true);
    try {
      const res = await fetch(`/api/lookup?w=${encodeURIComponent(card.word)}`);
      const data = (await res.json()) as LookupResult;
      const first = data.exact?.[0];
      setDefs(first ? first.defs.slice(0, 3) : null);
    } catch {
      setDefs(null);
    } finally {
      setLoadingDefs(false);
    }
  }

  async function grade(correct: boolean) {
    if (correct) setGoodCount((c) => c + 1);
    else setAgainCount((c) => c + 1);
    fetch("/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word: card.word, correct }),
    }).catch(() => {});
    next();
  }

  function next() {
    setRevealed(false);
    setDefs(null);
    if (idx + 1 >= total) setDone(true);
    else setIdx(idx + 1);
  }

  if (done) {
    return (
      <div className="timmy-card text-center py-10 space-y-4">
        <p className="font-display text-3xl font-normal">Session complete</p>
        <div className="flex flex-wrap justify-center gap-3 text-sm">
          <span className="timmy-status-pill">
            <span className="timmy-status-dot" style={{ backgroundColor: "var(--status-ok)" }} />
            <span className="tabular-nums">Remembered: {goodCount}</span>
          </span>
          <span className="timmy-status-pill">
            <span className="timmy-status-dot" style={{ backgroundColor: "var(--status-warn)" }} />
            <span className="tabular-nums">Missed: {againCount}</span>
          </span>
        </div>
        <p className="text-xs max-w-md mx-auto" style={{ color: "var(--fg-2)" }}>
          Words you miss return in 1 hour. Remembered words are spaced out over 1, 3, 7, 16, and 35 days.
        </p>
        <div className="pt-2">
          <Link href="/" className="timmy-btn timmy-btn-primary">
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs tabular-nums" style={{ color: "var(--fg-2)" }}>
        <span>
          Card {idx + 1} of {total}
        </span>
        <span>
          {goodCount} remembered, {againCount} again
        </span>
      </div>

      <div className="timmy-progress-track h-2">
        <div
          className="timmy-progress-fill"
          style={{ width: `${(idx / total) * 100}%` }}
        />
      </div>

      <div className="timmy-card text-center min-h-64 py-8 px-6 flex flex-col items-center justify-center gap-4">
        {!revealed ? (
          <>
            <div className="font-hanzi text-5xl font-semibold">{card.word}</div>
            {card.sentence && (
              <div className="font-hanzi text-sm max-w-sm" style={{ color: "var(--fg-2)" }}>
                {card.sentence}
              </div>
            )}
            <button
              type="button"
              onClick={() => void reveal()}
              className="timmy-btn timmy-btn-primary mt-2"
            >
              Show answer
            </button>
          </>
        ) : (
          <>
            <div className="font-hanzi text-4xl font-semibold">{card.word}</div>
            {card.pinyin && (
              <div className="text-lg font-medium" style={{ color: "var(--accent)" }}>
                {card.pinyin}
              </div>
            )}
            {loadingDefs && (
              <p className="text-xs" style={{ color: "var(--fg-2)" }}>
                Loading definition…
              </p>
            )}
            {defs && defs.length > 0 && (
              <ul className="text-sm text-left space-y-1.5 max-w-sm w-full">
                {defs.map((d, i) => (
                  <li
                    key={i}
                    className="leading-relaxed py-1"
                    style={{
                      borderBottom: i < defs.length - 1 ? "1px solid var(--border-subtle)" : "none",
                      color: "var(--fg-1)",
                    }}
                  >
                    {d}
                  </li>
                ))}
              </ul>
            )}
            {!loadingDefs && (!defs || defs.length === 0) && (
              <p className="text-xs" style={{ color: "var(--fg-2)" }}>
                No dictionary entry found.
              </p>
            )}
            {card.sentence && (
              <div
                className="font-hanzi text-sm max-w-sm pt-3 w-full"
                style={{
                  color: "var(--fg-2)",
                  borderTop: "1px solid var(--border-subtle)",
                }}
              >
                {card.sentence}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 w-full max-w-xs pt-2">
              <button
                type="button"
                onClick={() => void grade(false)}
                className="timmy-btn timmy-btn-secondary"
              >
                Forgot
              </button>
              <button
                type="button"
                onClick={() => void grade(true)}
                className="timmy-btn timmy-btn-primary"
              >
                Got it
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
