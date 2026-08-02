"use client";

import { useState } from "react";
import styles from "./styles.module.css";

interface CheckResult {
  score: number;
  verdict: string;
  domain: string;
  pagesChecked: number;
  checks: Array<{ ok: boolean; label: string }>;
}

function scoreColor(score: number): string {
  if (score >= 70) return "var(--pos)";
  if (score >= 40) return "var(--warn)";
  return "var(--neg)";
}

export function AiReadinessCheck() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);

  async function run() {
    const value = url.trim();
    if (!value || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/public/ai-readiness", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: value }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Check failed — try again");
      setResult(json as CheckResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check failed — try again");
    } finally {
      setLoading(false);
    }
  }

  const ringCircumference = 2 * Math.PI * 40;

  return (
    <main className={styles.page}>
      <div className={styles.brandBar}>
        <div className={`${styles.markWrap} ${loading ? styles.thinking : ""}`}>
          <span className={styles.markOrbit} aria-hidden />
          <span className={styles.mark} aria-hidden>
            C
          </span>
        </div>
        <span className={styles.wordmark}>
          Cler<em>aEO</em>
        </span>
      </div>

      <h1 className={styles.title}>
        Is AI recommending <em>your brand</em> — or your competitor?
      </h1>
      <p className={styles.subtitle}>
        Free AI-readiness check of any website. No signup, no credit card —
        results in about 30 seconds.
      </p>

      <form
        className={styles.inputRow}
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://yourbrand.com"
          aria-label="Website URL to check"
          disabled={loading}
        />
        <button type="submit" disabled={loading || !url.trim()}>
          {loading ? "Checking…" : "Check my site →"}
        </button>
      </form>
      <p className={styles.hint}>
        We fetch your public pages only — nothing is stored.
      </p>

      {error ? (
        <p className={styles.error} role="status">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className={styles.loadingBox} role="status">
          <span className={styles.spinner} aria-hidden />
          Reading your site — robots.txt, llms.txt, structured data, freshness…
        </div>
      ) : null}

      {result ? (
        <section className={styles.result} aria-label="Check result">
          <div className={styles.resultTop}>
            <div className={styles.ring}>
              <svg viewBox="0 0 92 92" width="92" height="92" aria-hidden="true">
                <circle
                  cx="46"
                  cy="46"
                  r="40"
                  fill="none"
                  stroke="var(--ink-200)"
                  strokeWidth="8"
                />
                <circle
                  cx="46"
                  cy="46"
                  r="40"
                  fill="none"
                  stroke={scoreColor(result.score)}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${(ringCircumference * result.score) / 100} ${ringCircumference}`}
                  transform="rotate(-90 46 46)"
                />
              </svg>
              <span
                className={styles.ringNum}
                style={{ color: scoreColor(result.score) }}
              >
                {result.score}
              </span>
            </div>
            <div className={styles.verdict}>
              <h2>{result.verdict}</h2>
              <p>
                {result.domain} · {result.pagesChecked} page
                {result.pagesChecked === 1 ? "" : "s"} checked · the full
                30-page audit comes with a free account
              </p>
            </div>
          </div>

          <div className={styles.checks}>
            {result.checks.map((check) => (
              <div key={check.label} className={styles.check}>
                <span className={check.ok ? styles.ok : styles.bad} aria-hidden>
                  {check.ok ? "✓" : "✗"}
                </span>
                {check.label}
              </div>
            ))}
          </div>

          <div className={styles.upsell}>
            <span className={styles.lock} aria-hidden>
              🔒
            </span>
            <div>
              <b>What does ChatGPT actually say about you?</b>
              <br />
              <span>
                See every AI answer, your rank against competitors, and the
                fixes — 2 minutes to set up.
              </span>
            </div>
            <a className={styles.cta} href="/auth?next=/onboarding">
              See my AI answers →
            </a>
          </div>
        </section>
      ) : null}

      <p className={styles.footer}>
        Static checks on up to 5 public pages. Signed-in audits cover 30 pages,
        AI-crawler detail and prioritized fixes.
      </p>
    </main>
  );
}
