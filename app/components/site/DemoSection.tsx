"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { CALENDLY, CONTACT, href } from "./site-config";
import { DEMO } from "./site-data";

/**
 * Demo request: a five-field form beside a Calendly inline embed.
 *
 * CALENDLY.url is null until the real scheduling link is supplied, and this
 * renders a plain contact panel in its place rather than an empty iframe.
 * The embed also needs the Calendly hosts allowed in the CSP (next.config.ts).
 */
export function DemoSection() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    const form = e.currentTarget;
    const data = new FormData(form);

    try {
      const res = await fetch("/api/demo-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          company: data.get("company"),
          website: data.get("website"),
          goal: data.get("goal"),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Could not send that just now");
      }
      setSent(true);
      form.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send that just now");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="site-demo" id="contact">
      <p className="site-eyebrow site-mono">{DEMO.eyebrow}</p>
      <h2>{DEMO.title}</h2>
      <p className="site-demo-intro">{DEMO.body}</p>

      <div className="site-demo-grid">
        <form className="site-form" onSubmit={onSubmit}>
          <div className="site-form-row">
            <label className="site-field site-mono">
              NAME
              <input name="name" required placeholder="Jane Doe" autoComplete="name" />
            </label>
            <label className="site-field site-mono">
              WORK EMAIL
              <input
                name="email"
                required
                type="email"
                placeholder="jane@brand.com"
                autoComplete="email"
              />
            </label>
          </div>
          <div className="site-form-row">
            <label className="site-field site-mono">
              COMPANY
              <input name="company" placeholder="Brand Inc." autoComplete="organization" />
            </label>
            <label className="site-field site-mono">
              WEBSITE
              <input name="website" placeholder="brand.com" autoComplete="url" />
            </label>
          </div>
          <label className="site-field site-mono">
            WHAT DO YOU WANT TO IMPROVE?
            <textarea
              name="goal"
              rows={4}
              placeholder="We keep getting left out of ChatGPT answers for our category…"
            />
          </label>
          <button type="submit" className="site-form-submit" disabled={busy || sent}>
            {sent ? "Thanks — we’ll be in touch" : busy ? "Sending…" : "Request demo"}
          </button>
          {error ? (
            <p className="site-form-note" role="alert" style={{ color: "#B4442F" }}>
              {error}
            </p>
          ) : null}
          <p className="site-form-note">
            Prefer to just watch first? <a href={href("/first-scan")}>Run a free scan</a>{" "}
            before you book.
          </p>
        </form>

        <div className="site-booking">
          <div className="site-booking-head">
            <span className="site-booking-dot" />
            <span className="site-booking-label site-mono">
              {CALENDLY.url ? "PICK A TIME · 30 MIN · ZOOM" : "SCHEDULING LINK COMING SOON"}
            </span>
          </div>
          {CALENDLY.url ? (
            <CalendlyEmbed url={CALENDLY.url} />
          ) : (
            <div className="site-booking-fallback">
              <p>
                Send the form and we’ll reply with times, or email{" "}
                <a href={`mailto:${CONTACT.general}`}>{CONTACT.general}</a> directly.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Loads Calendly's widget script once, on mount. Requires
 * script-src https://assets.calendly.com and frame-src https://calendly.com
 * in the CSP.
 */
function CalendlyEmbed({ url }: { url: string }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const SRC = "https://assets.calendly.com/assets/external/widget.js";
    if (document.querySelector(`script[src="${SRC}"]`)) return;
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    document.body.appendChild(s);
  }, []);

  return (
    <div
      ref={ref}
      className="calendly-inline-widget site-booking-widget"
      data-url={url}
    />
  );
}
