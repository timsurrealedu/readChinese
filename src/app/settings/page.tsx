"use client";

import { useEffect, useRef, useState } from "react";
import { IconCheck } from "@/components/solace-icons";
import { THEMES } from "@/components/timmy-runtime";

interface SettingsView {
  baseUrl: string;
  model: string;
  hasKey: boolean;
  keyPreview: string | null;
}

interface TimmyWindow {
  TimmyUI?: {
    setTheme?: (id: string, el: HTMLElement) => void;
    confirm?: (el: HTMLElement) => void;
    shake?: (el: HTMLElement) => void;
  };
}

const PRESETS = [
  { label: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  { label: "Ollama", baseUrl: "http://localhost:11434/v1", model: "qwen2.5:7b" },
];

export default function SettingsPage() {
  const saveBtnRef = useRef<HTMLButtonElement>(null);
  const [activeTheme, setActiveTheme] = useState<string>("morning-fjord");
  const [view, setView] = useState<SettingsView | null>(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const syncTheme = () => {
      const current = document.documentElement.getAttribute("data-theme");
      if (current) {
        setActiveTheme(current);
      } else {
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        setActiveTheme(prefersDark ? "velvet-orbit" : "morning-fjord");
      }
    };
    syncTheme();
    const obs = new MutationObserver(syncTheme);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json() as Promise<SettingsView>)
      .then((v) => {
        setView(v);
        setBaseUrl(v.baseUrl);
        setModel(v.model);
      })
      .catch(() => setError("Failed to load settings"));
  }, []);

  function pickTheme(id: string, btn: HTMLButtonElement) {
    const timmy = (window as unknown as TimmyWindow).TimmyUI;
    if (timmy?.setTheme) {
      timmy.setTheme(id, btn);
    } else {
      document.documentElement.setAttribute("data-theme", id);
    }
    setActiveTheme(id);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    const timmy = (window as unknown as TimmyWindow).TimmyUI;
    try {
      const body: Record<string, string> = { baseUrl, model };
      if (apiKey.trim()) body.apiKey = apiKey.trim();
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as SettingsView & { error?: string };
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setView(data);
      setApiKey("");
      setMessage("Saved");
      if (saveBtnRef.current) timmy?.confirm?.(saveBtnRef.current);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
      if (saveBtnRef.current) timmy?.shake?.(saveBtnRef.current);
    } finally {
      setBusy(false);
    }
  }

  async function clearKey() {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings", { method: "DELETE" });
      const data = (await res.json()) as SettingsView;
      setView(data);
      setMessage("Key cleared");
    } catch {
      setError("Failed to clear key");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="timmy-main timmy-shell page-shell max-w-2xl">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight">
          Settings
        </h1>
        {view && (
          <span
            className="inline-flex items-center gap-1.5 text-xs font-medium"
            style={{ color: view.hasKey ? "var(--status-ok)" : "var(--fg-2)" }}
          >
            {view.hasKey && <IconCheck size={14} />}
            <span>{view.hasKey ? "Connected" : "Not set"}</span>
          </span>
        )}
      </div>

      <section className="timmy-card space-y-3" style={{ padding: "1rem 1.125rem" }}>
        <h2 className="text-sm font-semibold" style={{ color: "var(--fg-0)" }}>
          Theme
        </h2>
        <div className="flex flex-wrap gap-2">
          {THEMES.map((t) => {
            const selected = activeTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={selected}
                onClick={(e) => pickTheme(t.id, e.currentTarget)}
                className="timmy-chip min-h-[44px]"
              >
                <span
                  className="inline-flex items-center justify-center w-5 h-5 rounded-full shrink-0"
                  style={{
                    backgroundColor: t.canvas,
                    border: "1px solid var(--border-control)",
                  }}
                  aria-hidden="true"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: t.dot }}
                  />
                </span>
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <form
        onSubmit={save}
        className="timmy-card space-y-4"
        style={{ padding: "1rem 1.125rem" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold" style={{ color: "var(--fg-0)" }}>
            AI provider
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setBaseUrl(p.baseUrl);
                  setModel(p.model);
                }}
                className="timmy-chip text-xs min-h-[44px]"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="settings-base-url" className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
            Base URL
          </label>
          <input
            id="settings-base-url"
            type="url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.openai.com/v1"
            className="timmy-input text-base sm:text-sm"
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="settings-model" className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
            Model
          </label>
          <input
            id="settings-model"
            type="text"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="gpt-4o-mini"
            className="timmy-input text-base sm:text-sm"
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="settings-api-key" className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
            API key
          </label>
          <div className="flex items-center gap-2">
            <input
              id="settings-api-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                view?.hasKey ? `Saved ${view.keyPreview}` : "sk-..."
              }
              className="timmy-input text-base sm:text-sm flex-1 min-w-0"
            />
            {view?.hasKey && (
              <button
                type="button"
                onClick={clearKey}
                disabled={busy}
                className="timmy-btn timmy-btn-ghost shrink-0 min-h-[44px] px-3"
                style={{ color: "var(--status-err)" }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {message && (
          <p role="status" className="timmy-alert flex items-center gap-2 text-xs">
            <IconCheck size={14} style={{ color: "var(--status-ok)" }} />
            <span>{message}</span>
          </p>
        )}
        {error && (
          <p role="alert" className="timmy-alert-err text-xs">
            {error}
          </p>
        )}

        <div className="pt-1">
          <button
            ref={saveBtnRef}
            type="submit"
            disabled={busy}
            className="timmy-btn timmy-btn-primary"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </main>
  );
}
