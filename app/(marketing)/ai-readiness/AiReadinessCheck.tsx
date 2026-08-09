"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { href, liveEngineSentence } from "@/app/components/site/site-config";
import styles from "./styles.module.css";

interface CheckResult {
  score: number;
  verdict: string;
  domain: string;
  pagesChecked: number;
  checks: Array<{ ok: boolean; label: string }>;
}

/**
 * Free AI-readiness check — the public lead magnet.
 *
 * Gate design: the score and verdict render the moment the scan returns; only
 * the per-check findings sit behind name + email. Asking before any value has
 * landed is what kills these tools, and a visitor who has just seen a bad
 * number is the one most willing to trade an address for the fixes.
 *
 * The gate is deliberately soft — the findings are already in the payload, so a
 * technical visitor can read them in devtools. Withholding them would need a
 * second round trip and an server-side session; not worth it for a lead magnet
 * whose whole job is goodwill.
 */
export function AiReadinessCheck() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);

  const [unlocked, setUnlocked] = useState(false);
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  async function run() {
    const value = url.trim();
    if (!value || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setUnlocked(false);
    setGateError(null);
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

  async function unlock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (gateBusy || !result) return;
    setGateBusy(true);
    setGateError(null);

    const data = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/demo-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "ai_readiness",
          name: data.get("name"),
          email: data.get("email"),
          website: result.domain,
          // Carrying the score makes the lead row useful on its own — a 33 is a
          // very different conversation from an 84.
          goal: `AI readiness check · scored ${result.score}/100 · ${result.pagesChecked} pages`,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Could not send your fixes just now");
      }
      setUnlocked(true);
    } catch (err) {
      setGateError(
        err instanceof Error ? err.message : "Could not send your fixes just now"
      );
    } finally {
      setGateBusy(false);
    }
  }

  const ringCircumference = 2 * Math.PI * 40;
  const failed = result ? result.checks.filter((c) => !c.ok).length : 0;

  function scoreTone(score: number): string {
    if (score >= 70) return "var(--ds-pos)";
    if (score >= 40) return "var(--ds-amber)";
    return "var(--ds-neg)";
  }

  return (
    <div className={styles.tool}>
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
        We only fetch pages that are already public. No account needed.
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
                  stroke="var(--stage-rule)"
                  strokeWidth="8"
                />
                <circle
                  cx="46"
                  cy="46"
                  r="40"
                  fill="none"
                  stroke={scoreTone(result.score)}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${(ringCircumference * result.score) / 100} ${ringCircumference}`}
                  transform="rotate(-90 46 46)"
                />
              </svg>
              <span
                className={styles.ringNum}
                style={{ color: scoreTone(result.score) }}
              >
                {result.score}
              </span>
            </div>
            <div className={styles.verdict}>
              <h2>{result.verdict}</h2>
              <p>
                {result.domain} · {result.pagesChecked} page
                {result.pagesChecked === 1 ? "" : "s"} checked · AI Readiness score
              </p>
            </div>
          </div>

          <div
            className={`${styles.checksWrap}${unlocked ? "" : ` ${styles.locked}`}`}
          >
            <div className={styles.checks} aria-hidden={unlocked ? undefined : true}>
              {result.checks.map((check) => (
                <div key={check.label} className={styles.check}>
                  <span className={check.ok ? styles.ok : styles.bad} aria-hidden>
                    {check.ok ? "✓" : "✗"}
                  </span>
                  {check.label}
                </div>
              ))}
            </div>
            {unlocked ? null : (
              <div className={styles.lockTag} aria-hidden>
                <span>
                  🔒 {result.checks.length} finding
                  {result.checks.length === 1 ? "" : "s"} · unlock below
                </span>
              </div>
            )}
          </div>

          {unlocked ? null : (
            <form className={styles.gate} onSubmit={unlock}>
              <p className={styles.gateTitle}>
                {failed > 0
                  ? `See the ${failed} thing${failed === 1 ? "" : "s"} holding you back`
                  : "See the full findings"}
              </p>
              <p className={styles.gateBody}>
                We&rsquo;ll show them here and email you a copy, so you can forward it
                to whoever owns the site. No sequence, no sales drip.
              </p>
              <div className={styles.gateRow}>
                <input
                  name="name"
                  required
                  placeholder="Your name"
                  aria-label="Your name"
                  autoComplete="name"
                  disabled={gateBusy}
                />
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="you@company.com"
                  aria-label="Your email"
                  autoComplete="email"
                  disabled={gateBusy}
                />
                <button type="submit" disabled={gateBusy}>
                  {gateBusy ? "Unlocking…" : "Unlock my fixes →"}
                </button>
              </div>
              {gateError ? (
                <p role="alert" className={styles.gateError}>
                  {gateError}
                </p>
              ) : null}
            </form>
          )}

          <div className={styles.upsell}>
            <span className={styles.lock} aria-hidden>
              🔒
            </span>
            <div>
              <b>This says AI can read you. It doesn&rsquo;t say what AI says about you.</b>
              <br />
              <span>
                Get a real scan across {liveEngineSentence()} — your rank, your share
                of voice, and who is winning the answers you want.
              </span>
            </div>
            <Link className={styles.cta} href={href("/first-scan")}>
              Get my free scan →
            </Link>
          </div>
        </section>
      ) : null}

      <p className={styles.footer}>
        Static checks on up to 5 public pages — no AI models are queried, so this is
        free to run and free to re-run. Fix something, check again, watch it move.
      </p>
    </div>
  );
}
