"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconArrowEast, IconUpload } from "@/components/solace-icons";

export default function AddTextForm({ onSuccess }: { onSuccess?: () => void }) {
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
      setError("Could not read file (.txt)");
    }
    e.target.value = "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!body.trim()) {
      setError("Paste Chinese text first");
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
      onSuccess?.();
      router.push(`/read/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3.5">
      <div className="grid gap-1.5">
        <label htmlFor="text-title" className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
          Title
        </label>
        <input
          id="text-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Optional title"
          className="timmy-input text-base sm:text-sm"
        />
      </div>

      <div className="grid gap-1.5">
        <label htmlFor="text-body" className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
          Text
        </label>
        <textarea
          id="text-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Paste Mandarin text here..."
          rows={5}
          aria-describedby={error ? "add-text-error" : undefined}
          className="timmy-textarea font-hanzi text-base sm:text-sm"
        />
      </div>

      {error && (
        <p id="add-text-error" role="alert" className="timmy-alert-err text-xs">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="timmy-btn timmy-btn-secondary cursor-pointer">
          <IconUpload size={16} />
          <span>Upload .txt</span>
          <input
            type="file"
            accept=".txt,text/plain"
            onChange={(e) => void onFile(e)}
            className="hidden"
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          className="timmy-btn timmy-btn-primary"
        >
          <span>{busy ? "Opening…" : "Open"}</span>
          <IconArrowEast size={16} className="timmy-btn-trailing-arrow" />
        </button>
      </div>
    </form>
  );
}
