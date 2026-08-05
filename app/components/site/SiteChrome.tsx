"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BRAND,
  FOOTER_LINKS,
  NAV_LINKS,
  SITE_BASE,
  href,
} from "./site-config";

/** The orbit mark: static ring + core, with the three satellites on a 9s spin. */
export function OrbitMark({ size = 20, spin = true }: { size?: number; spin?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden>
      <circle cx="50" cy="50" r="31" stroke="#FAFAFB" strokeWidth="4" opacity="0.35" />
      <circle cx="50" cy="50" r="13" fill="#21BCA9" />
      <g className={spin ? "site-nav-orbit" : undefined}>
        <circle cx="50" cy="19" r="8" fill="#FAFAFB" />
        <circle cx="77" cy="65" r="8" fill="#FAFAFB" opacity="0.55" />
        <circle cx="23" cy="65" r="8" fill="#FAFAFB" opacity="0.55" />
      </g>
    </svg>
  );
}

export function Wordmark({ accent = "var(--signal)" }: { accent?: string }) {
  return (
    <span>
      {BRAND.wordmark.lead}
      <span style={{ color: accent }}>{BRAND.wordmark.accent}</span>
      {BRAND.wordmark.trail}
    </span>
  );
}

const THEME_KEY = "cleraeo-site-theme";

/**
 * Sun/moon theme switch. The theme is a `site-dark` class on <html> (dark is
 * the default, matching the product); an inline pre-paint script in the site
 * layout applies the stored choice before hydration so there is no flash.
 */
export function ThemeToggle() {
  // Assume dark until mounted — the pre-paint script has already set the real
  // class, and reading it after mount keeps server and client HTML identical.
  const [dark, setDark] = useState(true);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("site-dark"));
  }, []);

  const flip = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("site-dark", next);
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {
      // storage unavailable (private mode) — the toggle still works for the session
    }
  };

  return (
    <button
      type="button"
      className="site-theme-toggle"
      onClick={flip}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
    >
      {dark ? (
        /* sun */
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4" />
        </svg>
      ) : (
        /* moon */
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
        </svg>
      )}
    </button>
  );
}

/**
 * Fixed pill navigation. Collapses to a toggle below 900px — the source design
 * is desktop-only and simply overflowed at narrow widths.
 */
export function SiteNav({ active }: { active?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="site-nav" data-open={open ? "true" : "false"}>
      <Link href={SITE_BASE || "/"} className="site-nav-brand">
        <OrbitMark />
        <Wordmark />
      </Link>

      <nav aria-label="Main navigation" className="site-nav-links">
        {NAV_LINKS.map((l) => (
          <Link
            key={l.label}
            href={l.href}
            className={active === l.label ? "is-active" : undefined}
            aria-current={active === l.label ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {l.label}
          </Link>
        ))}
      </nav>

      <div className="site-nav-end">
        <Link href={href("/#contact")} className="site-nav-cta">
          Book a demo ↗
        </Link>
        <ThemeToggle />
      </div>

      <button
        type="button"
        className="site-nav-toggle"
        aria-expanded={open}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Close" : "Menu"}
      </button>
    </header>
  );
}

/** The "NEW" pill fixed to the top-left of the dark stage. */
export function NewBadge() {
  return (
    <div className="site-badge site-mono">
      <span className="site-badge-dot" />
      NEW
    </div>
  );
}

/**
 * Launch strip above the nav. Dismissible, and the dismissal sticks for the
 * session so it never nags a returning reader mid-visit.
 */
export function AnnounceBar() {
  const [shown, setShown] = useState(true);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("cleraeo-announce") === "closed") setShown(false);
    } catch {
      // storage unavailable — just show it
    }
  }, []);

  if (!shown) return null;

  return (
    <div className="site-announce">
      <Link href={href("/first-scan")} className="site-announce-link">
        <span className="site-announce-dot" />
        <strong>ClerAEO AI is live</strong>
        <span className="site-announce-sep">·</span>
        Run your first free AI visibility scan
        <span className="site-post-arrow">→</span>
      </Link>
      <button
        type="button"
        className="site-announce-close"
        aria-label="Dismiss announcement"
        onClick={() => {
          setShown(false);
          try {
            sessionStorage.setItem("cleraeo-announce", "closed");
          } catch {
            // ignore
          }
        }}
      >
        ✕
      </button>
    </div>
  );
}

/** Footer used by every page except the home page, which has its own inline one. */
export function SiteFooter() {
  return (
    <footer className="site-page-footer">
      <Link href={SITE_BASE || "/"} className="site-nav-brand">
        <OrbitMark size={18} spin={false} />
        <Wordmark />
      </Link>
      <div className="site-page-footer-links">
        {FOOTER_LINKS.map((l) => (
          <Link key={l.label} href={l.href}>
            {l.label}
          </Link>
        ))}
      </div>
      <p className="site-mono">© 2026 {BRAND.name.toUpperCase()}</p>
    </footer>
  );
}
