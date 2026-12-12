import Link from "next/link";
import { connection } from "next/server";
import { DAILY_TARGET, FAMILIAR_EXPOSURES } from "@/lib/grade";
import {
  getAutoKnownCandidates,
  getCoverage,
  getNewCharsToday,
  getNextTargets,
  getRecentActivity,
  getRecommendation,
  getStreak,
} from "@/lib/stats";
import MarkKnownButton from "./mark-known-button";

export const metadata = { title: "Home" };

function pct(n: number, d: number): string {
  if (d === 0) return "0%";
  return `${Math.round((n / d) * 1000) / 10}%`;
}

export default async function DashboardPage() {
  await connection();

  const coverage = getCoverage();
  const newToday = getNewCharsToday();
  const streak = getStreak();
  const targets = getNextTargets(10);
  const activity = getRecentActivity(14);
  const recommendation = getRecommendation();
  const autoKnown = getAutoKnownCandidates(8);

  const maxEvents = Math.max(...activity.map((a) => a.events), 1);
  const knownPct = (coverage.known / coverage.goal) * 100;
  const encPct = Math.max((coverage.encountered / coverage.goal) * 100, knownPct);

  return (
    <main className="timmy-main timmy-shell max-w-4xl space-y-8">
      <section className="space-y-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight">
            Your path to 90% reading coverage
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--fg-2)" }}>
            <span className="tabular-nums">
              You have encountered {coverage.encountered} of the top {coverage.goal} Mandarin characters, with{" "}
              <span className="font-semibold" style={{ color: "var(--accent)" }}>
                {pct(coverage.known, coverage.goal)} mastered
              </span>{" "}
              (goal: {DAILY_TARGET} new characters per day).
            </span>
          </p>
        </div>

        <div className="timmy-progress-track h-7">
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
          <div
            className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums"
            style={{ color: "var(--fg-0)" }}
          >
            {coverage.encountered} / {coverage.goal}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1.4fr] gap-4 items-stretch">
        <div className="timmy-card flex flex-col justify-between">
          <div>
            <div className="text-3xl font-semibold tabular-nums">{newToday}</div>
            <div className="text-xs mt-1" style={{ color: "var(--fg-2)" }}>
              new chars today (target {DAILY_TARGET})
            </div>
          </div>
          <div className="timmy-progress-track h-2 mt-4">
            <div
              className="timmy-progress-fill"
              style={{ width: `${Math.min((newToday / DAILY_TARGET) * 100, 100)}%` }}
            />
          </div>
        </div>

        <div className="timmy-card flex flex-col justify-between">
          <div>
            <div className="text-3xl font-semibold tabular-nums">{streak}</div>
            <div className="text-xs mt-1" style={{ color: "var(--fg-2)" }}>
              day streak, read anything to keep it
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs" style={{ color: "var(--fg-2)" }}>
            <span
              className="timmy-status-dot"
              style={{ backgroundColor: streak > 0 ? "var(--status-ok)" : "var(--border-control)" }}
            />
            <span>{streak > 0 ? "Active reading habit" : "Start today"}</span>
          </div>
        </div>

        <div className="timmy-card flex flex-col justify-between">
          <div className="flex items-end gap-1.5 h-10">
            {activity.map((a) => (
              <div
                key={a.day}
                title={`${a.day}: ${a.events} reads`}
                className="flex-1 rounded-sm transition-[height,opacity]"
                style={{
                  height: `${Math.max((a.events / maxEvents) * 100, a.events > 0 ? 25 : 14)}%`,
                  backgroundColor: a.events > 0 ? "var(--accent)" : "var(--bg-well)",
                  opacity: a.events > 0 ? 0.85 : 1,
                }}
              />
            ))}
          </div>
          <div className="text-xs mt-3" style={{ color: "var(--fg-2)" }}>
            Last 14 days of reading
          </div>
        </div>
      </section>

      <section>
        {recommendation ? (
          <Link
            href={`/read/${recommendation.id}`}
            className="timmy-card-tonal block group"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-medium mb-1.5" style={{ color: "var(--accent)" }}>
                  <span className="timmy-status-dot" style={{ backgroundColor: "var(--accent)" }} />
                  <span>Recommended next read</span>
                </div>
                <div className="font-hanzi text-xl font-semibold group-hover:underline underline-offset-4">
                  {recommendation.title}
                </div>
                <div className="text-sm mt-1 tabular-nums" style={{ color: "var(--fg-1)" }}>
                  About {recommendation.pctUnknown}% new words, {recommendation.hanziCount} characters total
                </div>
                {recommendation.unknownChars.length > 0 && (
                  <div className="font-hanzi text-sm mt-2" style={{ color: "var(--fg-2)" }}>
                    New characters inside:{" "}
                    {recommendation.unknownChars.slice(0, 12).map((c, i) => (
                      <span key={i} className="inline-block mx-0.5">
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="shrink-0 mt-1 timmy-nav-arrow-east transition-transform group-hover:translate-x-1"
                style={{ color: "var(--accent)" }}
              >
                <circle cx="6.5" cy="12" r="1.8" fill="currentColor" fillOpacity="0.24" stroke="none" />
                <path d="M7.5 12h10.25" />
                <path d="M13.5 7.75C15.1 9.6 16.7 11 18.25 12c-1.55 1-3.15 2.4-4.75 4.25" />
              </svg>
            </div>
          </Link>
        ) : (
          <div className="timmy-empty-well space-y-3">
            <p className="text-sm" style={{ color: "var(--fg-1)" }}>
              No texts in your library yet. Add a Chinese passage to get personalized recommendations.
            </p>
            <Link href="/library" className="timmy-btn timmy-btn-primary">
              Open library
            </Link>
          </div>
        )}
      </section>

      {autoKnown.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: "var(--fg-0)" }}>
              Characters you have seen 5+ times
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--fg-2)" }}>
              Mark characters you already recognize to hide their pinyin while reading.
            </p>
          </div>
          <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {autoKnown.map((c) => (
              <li
                key={c.char}
                className="timmy-card flex items-center justify-between gap-2"
                style={{ padding: "0.75rem 1rem" }}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-hanzi text-2xl leading-none">{c.char}</div>
                  <div className="text-xs mt-1 tabular-nums" style={{ color: "var(--fg-2)" }}>
                    seen {c.exposures} times
                  </div>
                </div>
                <MarkKnownButton char={c.char} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: "var(--fg-0)" }}>
            Up next to learn
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--fg-2)" }}>
            High-frequency characters ordered by how often they appear in everyday Chinese.
          </p>
        </div>
        {targets.length === 0 ? (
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
            <span>You have covered every character in the top {coverage.goal}.</span>
          </div>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {targets.map((t) => (
              <li
                key={t.char}
                className="timmy-card flex items-center justify-between gap-2"
                style={{ padding: "0.75rem 0.875rem" }}
              >
                <div className="min-w-0">
                  <div className="font-hanzi text-2xl leading-none">{t.char}</div>
                  <div className="text-xs truncate mt-1 tabular-nums" style={{ color: "var(--fg-2)" }}>
                    #{t.rank} {t.pinyin?.split("/")[0] ?? ""}
                  </div>
                </div>
                <MarkKnownButton char={t.char} />
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs" style={{ color: "var(--fg-2)" }}>
          Characters count as known once marked or after {FAMILIAR_EXPOSURES}+ exposures in texts.
        </p>
      </section>
    </main>
  );
}
