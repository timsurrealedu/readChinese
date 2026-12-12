"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AddTextForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setBody(text);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 200));
      }
      setError(null);
    } catch {
      setError("Could not read that file (use UTF-8 .txt)");
    }
    e.target.value = "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!body.trim()) {
      setError("Paste some Chinese text first");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/texts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), body }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { id: number };
      router.push(`/read/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-1.5">
        <label htmlFor="text-title" className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
          Title <span className="font-normal" style={{ color: "var(--fg-2)" }}>(optional)</span>
        </label>
        <input
          id="text-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Short story or article title"
          className="timmy-input text-sm"
        />
      </div>

      <div className="grid gap-1.5">
        <label htmlFor="text-body" className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
          Chinese passage
        </label>
        <textarea
          id="text-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Paste Mandarin text here (one paragraph per line)..."
          rows={7}
          aria-describedby={error ? "add-text-error" : undefined}
          className="timmy-textarea font-hanzi"
        />
      </div>

      {error && (
        <p id="add-text-error" role="alert" className="timmy-alert-err">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={busy}
          className="timmy-btn timmy-btn-primary"
        >
          <span>{busy ? "Preparing text…" : "Open in reader"}</span>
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
            className="timmy-btn-trailing-arrow"
          >
            <circle cx="6.5" cy="12" r="1.8" fill="currentColor" fillOpacity="0.24" stroke="none" />
            <path d="M7.5 12h10.25" />
            <path d="M13.5 7.75C15.1 9.6 16.7 11 18.25 12c-1.55 1-3.15 2.4-4.75 4.25" />
          </svg>
        </button>

        <label className="timmy-btn timmy-btn-secondary">
          <span>Upload .txt file</span>
          <input
            type="file"
            accept=".txt,text/plain"
            onChange={(e) => void onFile(e)}
            className="hidden"
          />
        </label>
      </div>
    </form>
  );
}
