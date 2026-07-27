"use client";

import { apiFetch } from "@/lib/auth-client";
import { useCallback, useEffect, useState } from "react";

const FIELDS: { key: string; label: string; hint: string }[] = [
  { key: "brandVoice", label: "Brand voice", hint: "e.g. warm, expert, no-nonsense" },
  { key: "targetAudience", label: "Target audience", hint: "who you sell to" },
  { key: "products", label: "Products / services", hint: "what you offer" },
  { key: "differentiators", label: "Key differentiators", hint: "why you, not them" },
  { key: "writingStyle", label: "Writing style", hint: "how briefs should read" },
  { key: "thingsToAvoid", label: "Things to avoid", hint: "words, claims, tones to skip" },
  { key: "ctaStyle", label: "CTA style", hint: "how you ask readers to act" },
  { key: "additionalNotes", label: "Additional notes", hint: "anything else" },
];

export function BrandPanel() {
  const [kit, setKit] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [completeness, setCompleteness] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/workspace/brand-kit");
      const json = await res.json();
      if (res.ok) {
        setKit((json.kit ?? {}) as Record<string, string>);
        setCompleteness(json.validation?.completeness ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiFetch("/api/workspace/brand-kit", {
        method: "PUT",
        body: JSON.stringify({ kit }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not save");
      setCompleteness(json.validation?.completeness ?? null);
      setMsg("Saved");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Brand</h1>
        <p className="dash-page-sub">
          Your Brand Kit teaches ClerAEO how to write recommendations and briefs
          in your voice. The fuller it is, the better the output.
          {completeness !== null ? ` · ${Math.round(completeness)}% complete` : ""}
        </p>
      </header>

      {completeness !== null ? (
        <div className="cb-verdict">
          <div className="cb-verdict-main">
            <svg viewBox="0 0 28 28" className="ov8-score-ring" aria-hidden="true" style={{ width: 34, height: 34 }}>
              <circle cx="14" cy="14" r="11" fill="none" stroke="var(--ink-100)" strokeWidth="3.2" />
              <circle
                cx="14" cy="14" r="11" fill="none"
                stroke={completeness >= 70 ? "var(--accent)" : completeness >= 40 ? "var(--warn)" : "var(--neg)"}
                strokeWidth="3.2"
                strokeDasharray={`${((completeness / 100) * 69.1).toFixed(1)} 69.1`}
                strokeLinecap="round" transform="rotate(-90 14 14)"
              />
            </svg>
            <span className="cb-verdict-copy">
              Brand kit <strong>{completeness}% complete</strong> — briefs get sharper
              with every field you fill
            </span>
          </div>
        </div>
      ) : null}

      {loading ? (
        <p className="dash-page-sub">Loading…</p>
      ) : (
        <div className="dash-card">
          <div className="dash-brand-grid">
            {FIELDS.map((f) => (
              <label key={f.key} className="dash-brand-field">
                <span className="dash-brand-label">{f.label}</span>
                <textarea
                  className="dash-task-notes-input"
                  rows={2}
                  placeholder={f.hint}
                  value={kit[f.key] ?? ""}
                  onChange={(e) => setKit((k) => ({ ...k, [f.key]: e.target.value }))}
                />
              </label>
            ))}
          </div>
          <div className="dash-task-actions">
            <button type="button" className="dash-btn dash-btn-primary" disabled={saving} onClick={save}>
              {saving ? "Saving…" : "Save Brand Kit"}
            </button>
            {msg ? <span className="dash-cand-quota">{msg}</span> : null}
          </div>
        </div>
      )}
    </div>
  );
}
