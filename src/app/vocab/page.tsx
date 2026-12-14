import Link from "next/link";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { wordSrs } from "@/lib/schema";
import { IconCards, IconDaybook } from "@/components/solace-icons";
import { MasteryDots } from "@/components/visual-meters";

export const metadata = { title: "Vocabulary" };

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
    <main className="timmy-main timmy-shell page-shell max-w-4xl">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight">
              Vocab
            </h1>
            <span className="text-xs sm:text-sm tabular-nums" style={{ color: "var(--fg-2)" }}>
              {rows.length} saved
            </span>
            {due > 0 && (
              <span className="text-xs sm:text-sm font-semibold tabular-nums" style={{ color: "var(--accent)" }}>
                {due} due
              </span>
            )}
          </div>
        </div>
        {due > 0 && (
          <Link href="/review" className="timmy-btn timmy-btn-primary shrink-0">
            <IconCards size={16} />
            <span>Review ({due})</span>
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="timmy-empty-well flex flex-col items-center gap-3 py-10">
          <IconDaybook size={32} style={{ color: "var(--accent)" }} />
          <p className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
            No saved words
          </p>
          <Link href="/library" className="timmy-btn timmy-btn-primary">
            Browse library
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {rows.map((w) => {
            const isDue = w.dueAt <= now;
            return (
              <li
                key={w.word}
                className="timmy-card"
                style={{ padding: "0.875rem 1rem" }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <span className="font-hanzi text-xl font-semibold leading-tight">
                      {w.word}
                    </span>
                    {w.pinyin && (
                      <span className="text-sm font-medium truncate" style={{ color: "var(--accent)" }}>
                        {w.pinyin}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <MasteryDots level={w.intervalIndex + 1} />
                    {isDue && (
                      <span className="text-xs font-semibold" style={{ color: "var(--accent)" }}>
                        Due
                      </span>
                    )}
                  </div>
                </div>
                {w.sourceSentence && (
                  <p
                    className="font-hanzi text-xs mt-1.5 truncate"
                    style={{ color: "var(--fg-2)" }}
                  >
                    {w.sourceSentence}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
