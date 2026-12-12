import Link from "next/link";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { texts } from "@/lib/schema";
import { gradeAllTexts } from "@/lib/grade";
import AddTextForm from "./add-text-form";
import DeleteTextButton from "./delete-text-button";

export const metadata = { title: "Library" };

function difficultyDotColor(pct: number): string {
  if (pct === 0) return "var(--status-ok)";
  if (pct <= 10) return "var(--accent)";
  if (pct <= 25) return "var(--status-warn)";
  return "var(--status-err)";
}

export default async function LibraryPage() {
  await connection();

  const rows = db
    .select({
      id: texts.id,
      title: texts.title,
      hanziCount: texts.hanziCount,
      createdAt: texts.createdAt,
    })
    .from(texts)
    .orderBy(desc(texts.createdAt))
    .all();

  const grades = new Map(gradeAllTexts().map((g) => [g.id, g.grade]));

  return (
    <main className="timmy-main timmy-shell max-w-4xl space-y-10">
      <section className="space-y-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight">
            Add Chinese text
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--fg-2)" }}>
            Paste any Mandarin story, article, or dialogue. Words are split automatically with pinyin and tap-to-translate.
          </p>
        </div>
        <div className="timmy-card">
          <AddTextForm />
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-normal tracking-tight">
            Your library
          </h2>
          <span className="text-xs tabular-nums" style={{ color: "var(--fg-2)" }}>
            {rows.length} {rows.length === 1 ? "text" : "texts"}
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="timmy-empty-well space-y-2">
            <p className="text-sm" style={{ color: "var(--fg-1)" }}>
              No texts yet. Paste one above, or run{" "}
              <code
                className="text-xs rounded px-1.5 py-0.5"
                style={{ backgroundColor: "var(--bg-well)", fontFamily: "var(--font-mono)" }}
              >
                npm run db:seed
              </code>{" "}
              for starter texts.
            </p>
          </div>
        ) : (
          <ul className="timmy-list-card">
            {rows.map((t) => {
              const grade = grades.get(t.id);
              const pctNew = grade?.pctUnknown ?? 0;
              return (
                <li
                  key={t.id}
                  className="timmy-list-row timmy-list-row-interactive flex items-center gap-3 px-4 sm:px-5 py-3.5"
                >
                  <Link href={`/read/${t.id}`} className="flex-1 min-w-0 group">
                    <span className="font-hanzi block truncate text-base font-medium group-hover:underline underline-offset-4">
                      {t.title}
                    </span>
                    <span
                      className="block text-xs mt-0.5 tabular-nums"
                      style={{ color: "var(--fg-2)" }}
                    >
                      {t.hanziCount} characters, {new Date(t.createdAt).toLocaleDateString()}
                    </span>
                  </Link>
                  {grade && (
                    <span
                      title={`${grade.unknownChars.length} unfamiliar of ${grade.distinctHanzi} distinct chars`}
                      className="timmy-status-pill shrink-0"
                    >
                      <span
                        className="timmy-status-dot"
                        style={{ backgroundColor: difficultyDotColor(pctNew) }}
                      />
                      <span>{pctNew === 0 ? "Ready to read" : `${pctNew}% new words`}</span>
                    </span>
                  )}
                  <DeleteTextButton id={t.id} title={t.title} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
