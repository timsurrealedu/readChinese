"use client";

import { useEffect, useState } from "react";

interface SettingsView {
  baseUrl: string;
  model: string;
  hasKey: boolean;
  keyPreview: string | null;
}

export default function SettingsPage() {
  const [view, setView] = useState<SettingsView | null>(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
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
      setMessage("Settings saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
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
      setMessage("API key cleared");
    } catch {
      setError("Failed to clear key");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="timmy-main timmy-shell max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight">
          Settings
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--fg-2)" }}>
          Configure any OpenAI-compatible API for contextual reading analysis (OpenAI, DeepSeek, BytePlus Ark, Ollama). Your key is stored locally and never leaves this machine except to call the provider.
        </p>
      </div>

      <form onSubmit={save} className="timmy-card space-y-5">
        <div className="grid gap-1.5">
          <label htmlFor="settings-base-url" className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
            API Base URL
          </label>
          <input
            id="settings-base-url"
            type="url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.openai.com/v1"
            className="timmy-input text-sm"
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
            className="timmy-input text-sm"
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="settings-api-key" className="text-sm font-medium" style={{ color: "var(--fg-0)" }}>
            API Key
          </label>
          <input
            id="settings-api-key"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={
              view?.hasKey ? `Saved ${view.keyPreview}, leave blank to keep` : "sk-..."
            }
            className="timmy-input text-sm"
          />
          {view?.hasKey && (
            <div className="pt-1">
              <button
                type="button"
                onClick={clearKey}
                disabled={busy}
                className="timmy-btn timmy-btn-ghost timmy-btn-sm"
                style={{ color: "var(--status-err)" }}
              >
                Remove saved key
              </button>
            </div>
          )}
        </div>

        {message && (
          <p role="status" className="timmy-alert flex items-center gap-2">
            <span className="timmy-status-dot" style={{ backgroundColor: "var(--status-ok)" }} />
            <span>{message}</span>
          </p>
        )}
        {error && (
          <p role="alert" className="timmy-alert-err">
            {error}
          </p>
        )}

        <div className="pt-1">
          <button
            type="submit"
            disabled={busy}
            className="timmy-btn timmy-btn-primary"
          >
            {busy ? "Saving…" : "Save settings"}
          </button>
        </div>
      </form>
    </main>
  );
}
