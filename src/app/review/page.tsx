import Link from "next/link";
import { connection } from "next/server";
import { asc, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { wordSrs } from "@/lib/schema";
import ReviewSession, { type ReviewCard } from "./session";

export const metadata = { title: "Review" };

function currentTimeMs(): number {
  return new Date().getTime();
}

export default async function ReviewPage() {
  await connection();

  const now = currentTimeMs();
  const dueRows = db
    .select({
      word: wordSrs.word,
      pinyin: wordSrs.pinyin,
      sourceSentence: wordSrs.sourceSentence,
    })
    .from(wordSrs)
    .where(lte(wordSrs.dueAt, now))
    .orderBy(asc(wordSrs.dueAt))
    .limit(50)
    .all();

  const totals = db
    .select({
      saved: sql<number>`COUNT(*)`,
      dueSoon: sql<number>`COALESCE(SUM(CASE WHEN ${wordSrs.dueAt} <= ${now} THEN 1 ELSE 0 END), 0)`,
    })
    .from(wordSrs)
    .get();

  const cards: ReviewCard[] = dueRows.map((r) => ({
    word: r.word,
    pinyin: r.pinyin,
    sentence: r.sourceSentence,
  }));

  return (
    <main className="timmy-main timmy-shell max-w-2xl space-y-6">
      <div className="space-y-1">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline underline-offset-4"
          style={{ color: "var(--fg-2)" }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="scale-x-[-1]"
          >
            <circle cx="6.5" cy="12" r="1.8" fill="currentColor" fillOpacity="0.24" stroke="none" />
            <path d="M7.5 12h10.25" />
            <path d="M13.5 7.75C15.1 9.6 16.7 11 18.25 12c-1.55 1-3.15 2.4-4.75 4.25" />
          </svg>
          <span>Back to Home</span>
        </Link>
        <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight">
          Flashcard review
        </h1>
        <p className="text-sm tabular-nums" style={{ color: "var(--fg-2)" }}>
          {Number(totals?.saved ?? 0)} words saved, {cards.length} due now
        </p>
      </div>

      {cards.length === 0 ? (
        <div className="timmy-empty-well space-y-3">
          <p className="font-display text-2xl font-normal">All caught up</p>
          <p className="text-sm" style={{ color: "var(--fg-1)" }}>
            No flashcards are due right now.
          </p>
          <p className="text-xs" style={{ color: "var(--fg-2)" }}>
            Tap any word while reading and save it to add it to your review deck.
          </p>
          <div className="pt-2">
            <Link href="/library" className="timmy-btn timmy-btn-primary">
              Open library
            </Link>
          </div>
        </div>
      ) : (
        <ReviewSession cards={cards} />
      )}
    </main>
  );
}
