"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function MarkKnownButton({
  char,
  known,
}: {
  char: string;
  known?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    try {
      await fetch("/api/progress/known", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ char, known: !known }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      title={known ? "Mark as not known" : "I know this character"}
      aria-label={known ? `Mark ${char} as not known` : `Mark ${char} as known`}
      className="shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-semibold transition-[transform,background-color,border-color,color,opacity] disabled:opacity-45 cursor-pointer active:scale-95"
      style={
        known
          ? {
              backgroundColor: "var(--accent)",
              color: "var(--accent-ink)",
              border: "1px solid transparent",
            }
          : {
              backgroundColor: "var(--glass-well)",
              color: "var(--fg-1)",
              border: "1px solid var(--border-control)",
            }
      }
    >
      {known ? (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6.75 12.25l3.5 3.5 7-7.5" />
        </svg>
      ) : (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 6.5v11" />
          <path d="M6.5 12h11" />
        </svg>
      )}
    </button>
  );
}
