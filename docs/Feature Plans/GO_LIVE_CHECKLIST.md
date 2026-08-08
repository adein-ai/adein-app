# ClerAEO AI — go-live checklist

Branch `feature/design-8b` @ `dc7465d` · build green · 103 static pages · 50 sitemap URLs.
Everything below is the part that needs a human with account access.

---

## Step 1 — Create the Vercel project (5 min)

1. vercel.com → **Add New… → Project** → import `Rusty29-Pipelined/cleraeo-final`
2. Framework preset: **Next.js** (auto-detected)
3. **Production Branch: `feature/design-8b`** — under Settings → Git

> Why not `main`: this branch is **73 commits ahead** of it. That's the whole V1
> dashboard plus the marketing site. Merging all of it as the first act of going
> live is a large, hard-to-unwind change. Deploy the branch, confirm it's healthy
> on the real domain, then merge at your leisure.

`vercel.json` is committed and sets `maxDuration: 300` on the six long-running
API routes. **Those require Vercel Pro** — Hobby caps functions at 60s. The
marketing site is entirely static and unaffected either way; it's the dashboard
scan/insight routes that need Pro.

---

## Step 2 — Environment variables (5 min)

Copy the values from your local `.env.local`. Do not retype them by hand.

**Required for the marketing site to capture leads:**

| Variable | Used by |
|---|---|
| `SUPABASE_URL` | demo form, scan form |
| `SUPABASE_SERVICE_ROLE_KEY` | demo form, scan form |

Without these two, `/api/demo-request` returns 503 and the page shows
"This form isn't connected yet — email us instead." The site still renders
perfectly; you just silently lose every lead. **Do not skip these.**

**Also required, for the app routes that deploy alongside:**

| Variable |
|---|
| `NEXT_PUBLIC_SUPABASE_URL` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `OPENAI_API_KEY` |
| `ANTHROPIC_API_KEY` |
| `VISIBILITY_CRON_SECRET` |
| `VISIBILITY_MONTHLY_CALL_BUDGET` |

Set all of them for the **Production** environment.

---

## Step 3 — Domain (5 min + DNS propagation)

1. Vercel → Settings → Domains → add `cleraeoai.com` **and** `www.cleraeoai.com`
2. Point DNS at your registrar per Vercel's instructions (A record for apex,
   CNAME for www)
3. Pick one canonical — the site's metadata uses the **apex** (`cleraeoai.com`),
   so set `www` to redirect to apex, not the other way round

---

## Step 4 — Smoke test on the real domain (5 min)

- [ ] `/` loads, orb renders, dark/light toggle works
- [ ] `/pricing` shows Standard + Pro and the seven-engine row
- [ ] `/resources` filter chips work; open one article
- [ ] `/glossary` and one term page
- [ ] `/compare/cleraeo-vs-profound`
- [ ] **Submit the free-scan form** → confirm a row appears in Supabase
      `waitlist_emails` with `source = 'first_scan'`
- [ ] `/robots.txt` and `/sitemap.xml` resolve and reference `cleraeoai.com`
- [ ] Paste the URL into Slack → OG card renders

---

## Step 5 — Day one, after DNS resolves

**Bing Webmaster Tools first.** ChatGPT browses Bing's index, not Google's. For
the goal of appearing when someone asks for the best AEO tools, this single step
outweighs everything else here.

1. bing.com/webmasters → add `cleraeoai.com` → verify → submit
   `https://cleraeoai.com/sitemap.xml` → request indexing on `/`,
   `/resources/best-aeo-tools-2026`, `/compare`, `/glossary`
2. Google Search Console → same
3. Entity consistency pass (LinkedIn, Crunchbase, G2, X) — exact wording in
   `LAUNCH_OUTREACH_AND_SEO_OPS.md`
4. Start the listicle outreach — templates in the same doc

---

## Open items that are not blockers, but are promises

1. **The free-scan SLA.** `/first-scan` says a scorecard arrives within 24 hours.
   Nothing sends it. Requests land in `waitlist_emails` tagged `first_scan` and
   someone must run and email them manually, every day, from launch. Either
   staff that or soften the copy.
2. **Legal entity** — `LEGAL.entity` in `app/components/site/site-config.ts` is
   the placeholder "ClerAEO AI"; privacy and terms render it verbatim.
3. **Calendly** — `CALENDLY.url` is `null`, so the demo section shows an email
   fallback. Not broken, just weaker than a live scheduler.
