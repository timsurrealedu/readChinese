import Link from "next/link";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { wordSrs } from "@/lib/schema";

export const metadata = { title: "Vocabulary" };

const INTERVAL_LABELS = ["1d", "3d", "7d", "16d", "35d"];

function currentTimeMs(): number {
  return new Date().getTime();
}

export default async function VocabPage() {
  await connection();

  const rows = db
    .select()
    .from(wordSrs)
    .orderBy(desc(wordSrs.createdAt))
    .all();

  const now = currentTimeMs();
  const due = rows.filter((r) => r.dueAt <= now).length;

  return (
    <main className="timmy-main timmy-shell max-w-4xl space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight">
            Saved vocabulary
          </h1>
          <p className="text-sm mt-1 tabular-nums" style={{ color: "var(--fg-2)" }}>
            {rows.length} {rows.length === 1 ? "word" : "words"} saved, {due} due for review
          </p>
        </div>
        {due > 0 && (
          <Link href="/review" className="timmy-btn timmy-btn-primary">
            Start review ({due})
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="timmy-empty-well space-y-3">
          <p className="text-sm" style={{ color: "var(--fg-1)" }}>
            No saved words yet. Tap any word in the reader and save it to build your review deck.
          </p>
          <Link href="/library" className="timmy-btn timmy-btn-primary">
            Browse library
          </Link>
        </div>
      ) : (
        <ul className="timmy-list-card">
          {rows.map((w) => {
            const isDue = w.dueAt <= now;
            return (
              <li
                key={w.word}
                className="timmy-list-row px-4 sm:px-5 py-3.5 flex items-start justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <Link
                      href="/library"
                      className="font-hanzi text-lg font-medium hover:underline underline-offset-4"
                    >
                      {w.word}
                    </Link>
                    {w.pinyin && (
                      <span className="text-xs" style={{ color: "var(--fg-2)" }}>
                        {w.pinyin}
                      </span>
                    )}
                  </div>
                  {w.sourceSentence && (
                    <p
                      className="font-hanzi text-xs mt-1 truncate"
                      style={{ color: "var(--fg-2)" }}
                    >
                      {w.sourceSentence}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <span className="timmy-status-pill">
                    <span
                      className="timmy-status-dot"
                      style={{
                        backgroundColor: isDue ? "var(--accent)" : "var(--fg-2)",
                      }}
                    />
                    <span>
                      {isDue ? "Due now" : `Due ${new Date(w.dueAt).toLocaleDateString()}`}
                    </span>
                  </span>
                  <div className="text-xs tabular-nums" style={{ color: "var(--fg-2)" }}>
                    Interval: {INTERVAL_LABELS[Math.min(w.intervalIndex, INTERVAL_LABELS.length - 1)]}, looked up {w.taps}{" "}
                    {w.taps === 1 ? "time" : "times"}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
