"use client";

import { FormEvent, useState } from "react";
import { ENGINES } from "./site-config";

/**
 * Free-scan request flow.
 *
 * Honesty note: the design mock for this page generated fake results from a
 * hash of the domain. That is never shipping. Until the public scan endpoint
 * is wired, this captures the scan request (domain, category, email) and the
 * scan is run and returned by email — a real promise we can keep today.
 */
export function ScanRequest() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [domain, setDomain] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    const data = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/demo-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "first_scan",
          email: data.get("email"),
          website: data.get("domain"),
          goal: `Free scan request · category: ${data.get("category") || "unspecified"}`,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Could not queue your scan just now");
      }
      setDomain(String(data.get("domain") ?? ""));
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not queue your scan just now");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="site-scan-card" role="status">
        <p className="site-scan-queued site-mono">SCAN QUEUED · {domain.toUpperCase()}</p>
        <h2 className="site-scan-done-title">Your scan is in the queue.</h2>
        <p className="site-scan-done-body">
          We run your prompts across {ENGINES.filter((e) => e.status === "live")
            .map((e) => e.name)
            .join(" and ")}{" "}
          and send the scorecard — visibility, share of voice, position and sentiment —
          to your inbox within 24 hours. No signup, no follow-up sequence.
        </p>
      </div>
    );
  }

  return (
    <form className="site-scan-card" onSubmit={onSubmit}>
      <div className="site-scan-fields">
        <input
          name="domain"
          required
          placeholder="yourbrand.com"
          aria-label="Your website domain"
          autoComplete="url"
        />
        <input
          name="category"
          placeholder="your category (e.g. CRM software)"
          aria-label="Your product category"
        />
        <input
          name="email"
          type="email"
          required
          placeholder="you@company.com"
          aria-label="Email to receive the scan"
          autoComplete="email"
        />
        <button type="submit" disabled={busy}>
          {busy ? "Queuing…" : "Scan my brand →"}
        </button>
      </div>
      {error ? (
        <p role="alert" className="site-scan-error">
          {error}
        </p>
      ) : null}
      <p className="site-scan-engines site-mono">
        WE CHECK ·{" "}
        {ENGINES.map(
          (e) => `${e.name.toUpperCase()}${e.status === "rolling-out" ? " (SOON)" : ""}`,
        ).join(" · ")}
      </p>
    </form>
  );
}
