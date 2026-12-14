import Link from "next/link";
import { connection } from "next/server";
import { pinyin } from "pinyin-pro";
import { DAILY_TARGET } from "@/lib/grade";
import { estimateReadMinutes } from "@/lib/difficulty";
import {
  getAutoKnownCandidates,
  getCoverage,
  getNewCharsToday,
  getNextTargets,
  getRecentActivity,
  getRecommendation,
  getStreak,
} from "@/lib/stats";
import { IconArrowEast, IconBook, IconOrbit } from "@/components/solace-icons";
import { DifficultyBars, GoalRing } from "@/components/visual-meters";
import CharacterDeck from "./character-deck";

export const metadata = { title: "Home" };

function resolveTargetPinyin(char: string, stored: string | null): string | null {
  const first = stored?.split("/")[0]?.trim() ?? "";
  if (first.length > 0 && !/^[0-9.]+$/.test(first)) return first;
  const computed = pinyin(char, { toneType: "symbol" }).trim();
  return computed.length > 0 ? computed : null;
}

export default async function DashboardPage() {
  await connection();

  const coverage = getCoverage();
  const newToday = getNewCharsToday();
  const streak = getStreak();
  const targets = getNextTargets(8).map((t) => ({
    char: t.char,
    rank: t.rank,
    pinyin: resolveTargetPinyin(t.char, t.pinyin),
  }));
  const activity = getRecentActivity(14);
  const recommendation = getRecommendation();
  const autoKnown = getAutoKnownCandidates(8);

  const maxEvents = Math.max(...activity.map((a) => a.events), 1);
  const knownPct = (coverage.known / coverage.goal) * 100;
  const encPct = Math.max((coverage.encountered / coverage.goal) * 100, knownPct);

  return (
    <main className="timmy-main timmy-shell home-shell max-w-4xl">
      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-display text-xl sm:text-2xl font-normal tracking-tight">
            Today
          </h1>
          <div className="text-xs sm:text-sm tabular-nums" style={{ color: "var(--fg-2)" }}>
            <span className="font-semibold" style={{ color: "var(--fg-0)" }}>
              {coverage.encountered}
            </span>
            {" / "}
            {coverage.goal}
          </div>
        </div>
        <div
          className="timmy-progress-track h-2 mt-2"
          role="progressbar"
          aria-label="Character coverage"
          aria-valuenow={coverage.encountered}
          aria-valuemin={0}
          aria-valuemax={coverage.goal}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-[width]"
            style={{
              width: `${Math.min(encPct, 100)}%`,
              backgroundColor: "var(--accent-soft)",
            }}
          />
          <div
            className="timmy-progress-fill absolute inset-y-0 left-0"
            style={{ width: `${Math.min(knownPct, 100)}%` }}
          />
        </div>
      </section>

      <section>
        {recommendation ? (
          <Link
            href={`/read/${recommendation.id}`}
            className="timmy-card-tonal timmy-card-interactive block group"
            style={{ padding: "0.875rem 1rem" }}
          >
            <div className="timmy-card-surface flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div
                  className="inline-flex items-center gap-1.5 text-xs font-medium"
                  style={{ color: "var(--accent)" }}
                >
                  <IconBook size={14} />
                  <span>Next read</span>
                </div>
                <div className="font-hanzi text-lg sm:text-xl font-semibold leading-snug truncate mt-0.5 group-hover:underline underline-offset-4">
                  {recommendation.title}
                </div>
                <div className="flex items-center gap-3 text-xs tabular-nums mt-1" style={{ color: "var(--fg-2)" }}>
                  <DifficultyBars pctUnknown={recommendation.pctUnknown} />
                  <span>{estimateReadMinutes(recommendation.hanziCount)}</span>
                  {recommendation.unknownChars.length > 0 && (
                    <span className="hidden sm:inline font-hanzi truncate">
                      {recommendation.unknownChars.slice(0, 8).join(" ")}
                    </span>
                  )}
                </div>
              </div>
              <IconArrowEast
                size={18}
                className="shrink-0 timmy-nav-arrow-east transition-transform group-hover:translate-x-1"
                style={{ color: "var(--accent)" }}
              />
            </div>
          </Link>
        ) : (
          <div
            className="timmy-empty-well flex items-center justify-between gap-4 text-left"
            style={{ padding: "1.25rem 1rem" }}
          >
            <div className="flex items-center gap-2.5">
              <IconBook size={18} style={{ color: "var(--accent)" }} />
              <p className="text-sm" style={{ color: "var(--fg-1)" }}>
                No stories yet
              </p>
            </div>
            <Link href="/library" className="timmy-btn timmy-btn-primary shrink-0">
              Add text
            </Link>
          </div>
        )}
      </section>

      <section>
        <div
          className="timmy-card grid grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)_minmax(0,1.35fr)] items-stretch"
          style={{ padding: "0.75rem 0" }}
        >
          <div className="px-3 sm:px-4 min-w-0 flex items-center gap-2.5">
            <GoalRing current={newToday} target={DAILY_TARGET} />
            <div className="min-w-0">
              <div className="text-base sm:text-lg font-semibold tabular-nums leading-tight">
                {newToday}
                <span className="text-xs font-normal" style={{ color: "var(--fg-2)" }}>
                  /{DAILY_TARGET}
                </span>
              </div>
              <div className="text-xs mt-0.5" style={{ color: "var(--fg-2)" }}>
                Today
              </div>
            </div>
          </div>

          <div
            className="px-3 sm:px-4 min-w-0 flex flex-col justify-center"
            style={{ borderInlineStart: "1px solid var(--border-subtle)" }}
          >
            <div className="flex items-center gap-1.5 text-base sm:text-lg font-semibold tabular-nums leading-tight">
              <IconOrbit
                size={16}
                style={{ color: streak > 0 ? "var(--accent)" : "var(--fg-2)" }}
              />
              <span>{streak}d</span>
            </div>
            <div className="text-xs mt-0.5" style={{ color: "var(--fg-2)" }}>
              Streak
            </div>
          </div>

          <div
            className="px-3 sm:px-4 min-w-0 flex flex-col justify-between"
            style={{ borderInlineStart: "1px solid var(--border-subtle)" }}
          >
            <div
              className="flex items-end gap-[2px] sm:gap-1 h-5"
              aria-label="Last 14 days activity"
            >
              {activity.map((a) => (
                <div
                  key={a.day}
                  title={`${a.day}: ${a.events} reads`}
                  className="flex-1 rounded-xs transition-[height,opacity]"
                  style={{
                    height: `${Math.max((a.events / maxEvents) * 100, a.events > 0 ? 28 : 16)}%`,
                    backgroundColor: a.events > 0 ? "var(--accent)" : "var(--bg-well)",
                    opacity: a.events > 0 ? 0.85 : 1,
                  }}
                />
              ))}
            </div>
            <div className="text-xs mt-1" style={{ color: "var(--fg-2)" }}>
              14 days
            </div>
          </div>
        </div>
      </section>

      <section>
        <CharacterDeck targets={targets} autoKnown={autoKnown} goal={coverage.goal} />
      </section>
    </main>
  );
}
