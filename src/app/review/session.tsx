"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import type { LookupResult } from "@/lib/cedict";
import { IconCheck, IconRewind } from "@/components/solace-icons";

export interface ReviewCard {
  word: string;
  pinyin: string | null;
  sentence: string | null;
}

interface TimmyWindow {
  TimmyUI?: {
    swap?: (
      mutateFn: () => void,
      opts?: { dir?: "forward" | "back"; trigger?: HTMLElement | null; stage?: HTMLElement | null }
    ) => void;
    confirm?: (el: HTMLElement) => void;
  };
}

export default function ReviewSession({ cards }: { cards: ReviewCard[] }) {
  const cardRef = useRef<HTMLDivElement>(null);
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
    if (revealed) return;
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

  function advance(trigger: HTMLElement) {
    const mutate = () => {
      setRevealed(false);
      setDefs(null);
      if (idx + 1 >= total) setDone(true);
      else setIdx((i) => i + 1);
    };
    const timmy = (window as unknown as TimmyWindow).TimmyUI;
    if (timmy?.swap && cardRef.current) {
      timmy.swap(() => flushSync(mutate), {
        dir: "forward",
        trigger,
        stage: cardRef.current,
      });
    } else {
      mutate();
    }
  }

  function grade(correct: boolean, btn: HTMLButtonElement) {
    if (correct) {
      setGoodCount((c) => c + 1);
      (window as unknown as TimmyWindow).TimmyUI?.confirm?.(btn);
    } else {
      setAgainCount((c) => c + 1);
    }
    fetch("/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word: card.word, correct }),
    }).catch(() => {});
    advance(btn);
  }

  if (done) {
    return (
      <div className="timmy-card text-center py-10 flex flex-col items-center gap-4">
        <IconCheck size={36} style={{ color: "var(--status-ok)" }} />
        <p className="font-display text-3xl font-normal">Done</p>
        <div className="flex items-center justify-center gap-3 text-sm tabular-nums">
          <span className="timmy-status-pill">
            <IconCheck size={14} style={{ color: "var(--status-ok)" }} />
            <span>{goodCount}</span>
          </span>
          <span className="timmy-status-pill">
            <IconRewind size={14} style={{ color: "var(--status-warn)" }} />
            <span>{againCount}</span>
          </span>
        </div>
        <Link href="/" className="timmy-btn timmy-btn-primary mt-1">
          Back home
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs tabular-nums" style={{ color: "var(--fg-2)" }}>
        <span>
          {idx + 1} / {total}
        </span>
        <span className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <IconCheck size={13} style={{ color: "var(--status-ok)" }} />
            {goodCount}
          </span>
          <span className="inline-flex items-center gap-1">
            <IconRewind size={13} style={{ color: "var(--status-warn)" }} />
            {againCount}
          </span>
        </span>
      </div>

      <div className="timmy-progress-track h-1.5">
        <div
          className="timmy-progress-fill"
          style={{ width: `${(idx / total) * 100}%` }}
        />
      </div>

      <div ref={cardRef}>
        <div
          onClick={!revealed ? () => void reveal() : undefined}
          className={`timmy-card text-center min-h-64 py-8 px-5 sm:px-6 flex flex-col items-center justify-center gap-4 ${
            !revealed ? "cursor-pointer" : ""
          }`}
        >
          {!revealed ? (
            <>
              <div className="font-hanzi text-5xl sm:text-6xl font-semibold">
                {card.word}
              </div>
              {card.sentence && (
                <div className="font-hanzi text-sm max-w-sm" style={{ color: "var(--fg-2)" }}>
                  {card.sentence}
                </div>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void reveal();
                }}
                className="timmy-btn timmy-btn-primary w-full max-w-xs min-h-[48px] mt-2"
              >
                Reveal
              </button>
            </>
          ) : (
            <>
              <div className="font-hanzi text-4xl sm:text-5xl font-semibold">
                {card.word}
              </div>
              {card.pinyin && (
                <div className="text-lg font-medium" style={{ color: "var(--accent)" }}>
                  {card.pinyin}
                </div>
              )}
              {loadingDefs && (
                <p className="text-xs" style={{ color: "var(--fg-2)" }}>
                  Loading…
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
                  No definition found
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
                  onClick={(e) => grade(false, e.currentTarget)}
                  className="timmy-btn timmy-btn-secondary min-h-[48px]"
                >
                  <IconRewind size={16} />
                  <span>Again</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => grade(true, e.currentTarget)}
                  className="timmy-btn timmy-btn-primary min-h-[48px]"
                >
                  <IconCheck size={16} />
                  <span>Got it</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
