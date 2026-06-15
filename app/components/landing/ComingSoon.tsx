"use client";

import { FormEvent, useState } from "react";
import { OrbitMark } from "./OrbitMark";
import { Wordmark } from "./Wordmark";

const DESIGN = 640;
const R = 212;
const C = 320;

const aiEngines = [
  { name: "ChatGPT", score: 78 },
  { name: "Perplexity", score: 65 },
  { name: "Gemini", score: 52 },
  { name: "Claude", score: 71 },
  { name: "Copilot", score: 48 },
];

const nodes = aiEngines.map((d, i) => {
  const a = ((-90 + i * 72) * Math.PI) / 180;
  return {
    ...d,
    x: C + R * Math.cos(a),
    y: C + R * Math.sin(a),
    deg: -90 + i * 72,
    dim: i % 2 === 1,
  };
});

function pct(value: number) {
  return `${(value / DESIGN) * 100}%`;
}

export function ComingSoon() {
  const [submitted, setSubmitted] = useState(false);
  const [email, setEmail] = useState("");
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const normalizedEmail = email.trim();
    if (!normalizedEmail || submitting) return;

    setSubmitError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(body.error ?? "Unable to join waitlist right now");
      }

      setSubmittedEmail(normalizedEmail);
      setSubmitted(true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to join waitlist right now";
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="clo">
      <div className="clo-atmosphere" aria-hidden />
      <div className="clo-dots" aria-hidden />

      <header className="clo-header">
        <Wordmark size={19} mark={26} />
        <div className="btn-teal">
          <span className="tdot" /> Coming Soon
        </div>
      </header>

      <main className="clo-main">
        <section className="clo-copy">
          <h1 className="rise clo-headline">
            See how your brand shows up across{" "}
            <span className="accent">every AI engine</span>
          </h1>
          {submitted ? (
            <div className="wl-done rise clo-waitlist">
              <span className="check">✓</span>
              <div>
                <div className="wl-done-t">You&apos;re on the list.</div>
                <div className="wl-done-s">
                  We&apos;ll email <b>{submittedEmail}</b> the moment early access opens.
                </div>
              </div>
            </div>
          ) : (
            <>
              <form className="wl rise clo-waitlist" onSubmit={onSubmit}>
                <input
                  id="wl-email"
                  type="email"
                  required
                  placeholder="you@company.com"
                  aria-label="Email address"
                  value={email}
                  disabled={submitting}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <button type="submit" disabled={submitting}>
                  {submitting ? "Joining..." : "Get early access"}
                </button>
              </form>
              {submitError ? (
                <p className="wl-error" role="alert">
                  {submitError}
                </p>
              ) : null}
            </>
          )}
        </section>

        <section className="clo-orbit" aria-hidden>
          <div className="clo-orbit-field">
            <div
              className="clo-radar-sweep"
              style={{
                left: pct(C - 300),
                top: pct(C - 300),
                width: pct(600),
                height: pct(600),
              }}
            />

            {[300, R, 120].map((r, i) => (
              <div
                key={r}
                className="clo-ring"
                style={{
                  left: pct(C - r),
                  top: pct(C - r),
                  width: pct(r * 2),
                  height: pct(r * 2),
                  borderColor: i === 1 ? "var(--line-2)" : "var(--line)",
                }}
              />
            ))}

            <div
              className="clo-center-glow"
              style={{
                left: pct(C - 90),
                top: pct(C - 90),
                width: pct(180),
                height: pct(180),
              }}
            />

            <div
              className="clo-outer-ring"
              style={{
                left: pct(C - 300),
                top: pct(C - 300),
                width: pct(600),
                height: pct(600),
              }}
            />

            {nodes.map((n, i) => {
              const right = n.x > C + 1;
              return (
                <div key={n.name} className="spoke">
                  <div
                    className="spoke-line"
                    style={{
                      left: pct(C),
                      top: pct(C),
                      width: pct(R),
                      transform: `rotate(${n.deg}deg)`,
                    }}
                  >
                    <div
                      className="signal"
                      style={{
                        animation: `cloFlow 3.4s linear ${i * 0.62}s infinite`,
                      }}
                    />
                  </div>
                  <div
                    className="spoke-node"
                    style={{
                      left: pct(n.x),
                      top: pct(n.y),
                    }}
                  >
                    <div
                      className={`spoke-node-row${right ? " reverse" : ""}`}
                    >
                      <span
                        className="spoke-dot"
                        style={{
                          background: n.dim
                            ? "rgba(250,250,251,0.34)"
                            : "var(--teal-bright)",
                          boxShadow: n.dim
                            ? "none"
                            : "0 0 14px var(--teal-glow)",
                        }}
                      />
                      <span
                        className="spoke-label"
                        style={{
                          color: n.dim ? "var(--ink-faint)" : "var(--ink)",
                        }}
                      >
                        {n.name}
                      </span>
                    </div>
                    <div className="vscore">{n.score}% visible</div>
                  </div>
                </div>
              );
            })}

            <div className="clo-nucleus">
              <OrbitMark spin={28} className="clo-orbit-mark-svg" />
            </div>
            <span className="mono clo-you-label">You</span>
          </div>
        </section>
      </main>

      <div className="pill-status rise clo-status">
        <span className="dot" /> Launching 2026
      </div>
    </div>
  );
}
