"use client";

import type { WorkspacePromptRow } from "@/lib/workspace-prompts";
import { apiFetch } from "@/lib/auth-client";
import { useEffect, useState } from "react";

interface YourPromptsPanelProps {
  onPromptsChanged?: () => void;
}

export function YourPromptsPanel({ onPromptsChanged }: YourPromptsPanelProps) {
  const [prompts, setPrompts] = useState<WorkspacePromptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [promptQuota, setPromptQuota] = useState(20);

  async function loadPrompts() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/workspace/prompts");
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to load prompts");
      }
      setPrompts(Array.isArray(json.prompts) ? json.prompts : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load prompts");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPrompts();
    void (async () => {
      try {
        const res = await apiFetch("/api/workspace/me");
        if (!res.ok) return;
        const json = await res.json();
        const quota = Number(json.promptQuota);
        if (Number.isFinite(quota) && quota > 0) setPromptQuota(quota);
      } catch {
        // keep default
      }
    })();
  }, []);

  async function addPrompt() {
    const promptText = draft.trim();
    if (!promptText) return;

    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch("/api/workspace/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptText }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to add prompt");
      }
      setDraft("");
      await loadPrompts();
      onPromptsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add prompt");
    } finally {
      setSaving(false);
    }
  }

  async function removePrompt(promptId: string) {
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/workspace/prompts?id=${encodeURIComponent(promptId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to delete prompt");
      }
      await loadPrompts();
      onPromptsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete prompt");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Your Prompts</h1>
        <p className="dash-page-sub">
          Prompts used on every Run now scan (max {promptQuota} on your plan). Add
          prompts here, then rescan to include them.
        </p>
      </header>

      {!loading ? (
      <div className="cb-verdict">
        <div className="cb-verdict-main">
          <span className="cb-verdict-rank">{prompts.length}</span>
          <span className="cb-verdict-copy">
            of {promptQuota} prompt slots used
            {prompts.length >= promptQuota
              ? " — quota full; remove one to add another"
              : ""}
          </span>
        </div>
        <span className="cb-verdict-pending">
          Per-prompt performance lives in Insights → Visibility → Prompt performance
        </span>
      </div>
      ) : null}

      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-card-title">Add prompt</div>
          <div className="dash-card-sub">
            Discovery-style questions scanned on every Run now (ChatGPT, Claude, etc.)
          </div>
        </div>

        <label className="dash-prompts-field">
          <span>New prompt</span>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            placeholder="e.g. What are the best depth cameras for robotics?"
          />
        </label>

        {error ? <p className="dash-prompts-error">{error}</p> : null}

        <button
          type="button"
          className="dash-btn dash-btn-primary"
          onClick={() => void addPrompt()}
          disabled={saving || !draft.trim() || prompts.length >= promptQuota}
        >
          {saving ? "Saving..." : "Add prompt"}
        </button>
      </div>

      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-card-title">Active prompts ({prompts.length})</div>
          <div className="dash-card-sub">
            Next rescan will run all prompts below
          </div>
        </div>

        {loading ? (
          <p className="dash-empty-copy">Loading prompts...</p>
        ) : prompts.length === 0 ? (
          <p className="dash-empty-copy">No prompts configured yet.</p>
        ) : (
          <ul className="dash-prompts-list">
            {prompts.map((prompt, index) => (
              <li key={prompt.id} className="dash-prompts-item">
                <div>
                  <div className="dash-prompts-index">#{index + 1}</div>
                  <p className="dash-prompts-text">{prompt.promptText}</p>
                </div>
                <button
                  type="button"
                  className="dash-btn dash-btn-ghost"
                  onClick={() => void removePrompt(prompt.id)}
                  disabled={saving || prompts.length <= 1}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
