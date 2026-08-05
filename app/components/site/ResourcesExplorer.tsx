"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import type { BlogPost } from "./blog-posts";
import { TAG_ACCENTS } from "./post-accents";
import { href } from "./site-config";

/**
 * Client half of the resources page: working category filter + post grid +
 * newsletter capture. The full post list is passed in from the server page so
 * every article link is still present in the server-rendered HTML (the filter
 * only hides cards, it never removes them from the DOM — crawlers see all).
 */

const TAGS = ["ALL", "FUNDAMENTALS", "PLAYBOOK", "TEARDOWN", "RESEARCH", "PRODUCT"] as const;

function formatDate(iso: string): string {
  return new Date(iso)
    .toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    .toUpperCase();
}

export function ResourcesExplorer({ posts }: { posts: BlogPost[] }) {
  const [tag, setTag] = useState<(typeof TAGS)[number]>("ALL");

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: posts.length };
    for (const p of posts) c[p.tag] = (c[p.tag] ?? 0) + 1;
    return c;
  }, [posts]);

  return (
    <>
      <div className="site-filter-row" role="tablist" aria-label="Filter articles by category">
        {TAGS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tag === t}
            className="site-filter-chip site-mono"
            data-active={tag === t ? "true" : "false"}
            onClick={() => setTag(t)}
          >
            {t}
            <span className="site-filter-count">{counts[t] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="site-post-grid" style={{ marginTop: 26 }}>
        {posts.map((post) => {
          const accent = TAG_ACCENTS[post.tag];
          const hidden = tag !== "ALL" && post.tag !== tag;
          return (
            <Link
              key={post.slug}
              href={href(`/resources/${post.slug}`)}
              className="site-post-card"
              style={hidden ? { display: "none" } : undefined}
            >
              <div className="site-post-thumb" style={{ background: accent.art }}>
                <span className="site-post-tag site-mono" style={{ color: accent.color }}>
                  {post.tag}
                </span>
                <span className="site-post-minutes site-mono">{post.minutes} MIN</span>
              </div>
              <div className="site-post-body">
                <p className="site-post-meta site-mono">{formatDate(post.date)}</p>
                <h3>{post.title}</h3>
                <p>{post.excerpt}</p>
                <span className="site-post-read">
                  Read <span className="site-post-arrow">→</span>
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <NewsletterCard />
    </>
  );
}

function NewsletterCard() {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "busy") return;
    setState("busy");
    const data = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/demo-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "citation_brief", email: data.get("email") }),
      });
      if (!res.ok) throw new Error();
      setState("done");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="site-cta-card" style={{ marginTop: 64 }}>
      <p className="site-page-eyebrow site-mono">THE CITATION BRIEF</p>
      <h2>One AEO teardown in your inbox, every week.</h2>
      <p>
        Marketing and growth teams learning to become the source AI recommends. No
        fluff, unsubscribe anytime.
      </p>
      {state === "done" ? (
        <p role="status" style={{ marginTop: 24, color: "var(--signal)", fontWeight: 500 }}>
          Subscribed ✓ — first brief lands this week.
        </p>
      ) : (
        <form className="site-newsletter-form" onSubmit={onSubmit}>
          <input
            name="email"
            type="email"
            required
            placeholder="you@company.com"
            aria-label="Email for The Citation Brief"
            autoComplete="email"
          />
          <button type="submit" disabled={state === "busy"}>
            {state === "busy" ? "Subscribing…" : "Subscribe"}
          </button>
          {state === "error" ? (
            <p role="alert" style={{ width: "100%", margin: "8px 0 0", fontSize: 13, color: "#e0654a" }}>
              That didn&rsquo;t go through — try again.
            </p>
          ) : null}
        </form>
      )}
    </div>
  );
}
