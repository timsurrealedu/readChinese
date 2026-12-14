import Link from "next/link";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { texts } from "@/lib/schema";
import { gradeAllTexts } from "@/lib/grade";
import { estimateReadMinutes } from "@/lib/difficulty";
import { IconArrowEast, IconBook } from "@/components/solace-icons";
import { DifficultyBars } from "@/components/visual-meters";
import AddTextDialog from "./add-text-dialog";
import DeleteTextButton from "./delete-text-button";

export const metadata = { title: "Library" };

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
    <main className="timmy-main timmy-shell page-shell max-w-4xl">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight">
            Library
          </h1>
          <span className="text-xs sm:text-sm tabular-nums" style={{ color: "var(--fg-2)" }}>
            {rows.length}
          </span>
        </div>
        <AddTextDialog />
      </div>

      {rows.length === 0 ? (
        <div className="timmy-empty-well flex flex-col items-center gap-3 py-10">
          <IconBook size={32} style={{ color: "var(--accent)" }} />
          <p className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
            No stories yet
          </p>
          <AddTextDialog />
        </div>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {rows.map((t) => {
            const grade = grades.get(t.id);
            const pctNew = grade?.pctUnknown ?? 0;
            return (
              <li
                key={t.id}
                className="timmy-card timmy-card-interactive flex items-stretch gap-1"
                style={{ padding: 0 }}
              >
                <Link
                  href={`/read/${t.id}`}
                  className="flex-1 min-w-0 flex flex-col justify-between gap-2.5 p-3.5 sm:p-4 group"
                >
                  <span className="font-hanzi block truncate text-lg font-semibold leading-snug group-hover:underline underline-offset-4">
                    {t.title}
                  </span>
                  <span
                    className="flex items-center justify-between gap-3 pt-2 text-xs tabular-nums"
                    style={{
                      color: "var(--fg-2)",
                      borderTop: "1px solid var(--border-subtle)",
                    }}
                  >
                    <span className="flex items-center gap-3">
                      <DifficultyBars pctUnknown={pctNew} />
                      <span>{estimateReadMinutes(t.hanziCount)}</span>
                    </span>
                    <IconArrowEast
                      size={16}
                      className="shrink-0 timmy-nav-arrow-east transition-transform group-hover:translate-x-1"
                      style={{ color: "var(--accent)" }}
                    />
                  </span>
                </Link>
                <div className="pt-2 pr-2 shrink-0">
                  <DeleteTextButton id={t.id} title={t.title} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
