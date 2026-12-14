import Link from "next/link";
import { connection } from "next/server";
import { asc, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { wordSrs } from "@/lib/schema";
import { IconCheck } from "@/components/solace-icons";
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

  const cards: ReviewCard[] = dueRows.map((r) => ({
    word: r.word,
    pinyin: r.pinyin,
    sentence: r.sourceSentence,
  }));

  return (
    <main className="timmy-main timmy-shell page-shell max-w-2xl">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight">
          Review
        </h1>
        {cards.length > 0 && (
          <span className="text-xs sm:text-sm tabular-nums font-medium" style={{ color: "var(--accent)" }}>
            {cards.length} due
          </span>
        )}
      </div>

      {cards.length === 0 ? (
        <div className="timmy-empty-well flex flex-col items-center gap-3 py-10">
          <IconCheck size={36} style={{ color: "var(--status-ok)" }} />
          <p className="font-display text-2xl font-normal">All caught up</p>
          <Link href="/library" className="timmy-btn timmy-btn-primary">
            Read next
          </Link>
        </div>
      ) : (
        <ReviewSession cards={cards} />
      )}
    </main>
  );
}
