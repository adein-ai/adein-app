# Founder Roadmap 2026-10

> SEO progress lives in [[SEO Workstream Status]].
> Agreed with the founder on 2026-10-02. This is the plan we follow from here. Work through it
> top to bottom; tick items off in place. Related: [[Marketing Site]], [[Launch Plan]],
> [[Pricing and Plans]], [[Open Questions]].

## Where we stand (estimate, 2026-10-02)

Roughly **50% of the way to launch**, counting everything. A judgement call, not a measurement.

| Area | Weight | Done | Notes |
|---|---|---|---|
| Product (V1 app) | 35% | ~90% | Feature-complete in production; post-dry-run list remains |
| Dry run / validation | 20% | ~50% | Runs to 2026-10-11, then review and fixes |
| Website and SEO setup | 10% | ~90% | GSC, Bing, IndexNow, GA4 live; technical items after dry run |
| Go-to-market setup | 10% | ~20% | Email, socials, API setup planned for 2026-10-03 |
| Content engine | 10% | ~10% | First report + newsletter on day 15 |
| Legal + payments | 5% | ~0% | See below |
| Sales: first paying customers | 10% | ~0% | Outreach, demos, payment flow, first invoice |

Target: dry run done 2026-10-11, fixes shipped late October, first paying brand mid-November.

## 1. Email on the domain (URGENT, planned 2026-10-03)

**Problem found 2026-10-02:** cleraeoai.com has **no MX record**, so it cannot receive mail. The
site shows `hello@cleraeoai.com` in three places; anything sent there bounces. Resend sending
(from `send.cleraeoai.com`) works, receiving does not.

- [x] Google Workspace, Business Starter, one user (check current India price at signup)
- [x] Mailbox `tejanshu@cleraeoai.com`; free aliases `sales@`, `hello@`, `support@`
- [x] GoDaddy DNS: Google MX, DKIM, root SPF `v=spf1 include:_spf.google.com ~all`, DMARC
- [x] Claude verified DNS (MX, SPF, DKIM, DMARC). Actual mailbox: contact@ with aliases hello@ team@ support@.
- [ ] Founder test delivery to hello@ + Show original check
- Rule: no cold outreach from cleraeoai.com. At volume, use a separate domain (e.g. getcleraeo.com).

## 2. Social pages (planned 2026-10-03)

- [ ] Claim the same handle everywhere (`@cleraeo` or closest), even unused platforms
- [ ] LinkedIn company page + polish founder profile (founder profile is the main channel)
- [ ] LinkedIn newsletter (launch here: LinkedIn invites all followers on day one)
- [ ] X, Instagram, YouTube (for the Cler video series), personal Reddit account

| Platform | Rhythm |
|---|---|
| LinkedIn (founder) | 3 posts/week; company page reshares |
| LinkedIn newsletter | Every 15 days, with the report |
| X | 3 to 5/week |
| Instagram | 2 carousels/week |
| YouTube | When video production resumes |
| Reddit | Helpful comments only, no pitching |

- [ ] Claude adds all profile URLs to the site's Organization `sameAs` (screenshot before deploy)

## 3. Weekly SEO routine (the "part-time SEO employee")

**Step 1, founder, ~30 min once (Claude guides live):**
- [ ] Google Cloud project + service account; enable Search Console API and GA Data API
- [ ] Add the service account email to Search Console (read) and GA (Viewer)
- [ ] Bing Webmaster Tools, Settings, generate API key
- [ ] Founder stores keys as routine secrets. Never paste keys into chat.

**Step 2, Claude:** `scripts/seo-weekly.mjs` in cleraeo-lp-react, one report from GSC + Bing + GA:
top queries and pages, pages at positions 8 to 20, impressions with no clicks, new and lost
queries, AI referrals (ChatGPT, Perplexity, Copilot, Gemini), leads by source.

**Step 3, Claude sets up, founder approves the schedule:** cloud routine, Mondays 09:00 IST.
1. Run the script, save the report in the repo
2. Draft one refresh + one new article on a branch (never main)
3. Open a PR; Vercel builds a preview
4. Send the founder a short summary with the preview link
5. Founder says go, merge, deploy; a GitHub Action runs IndexNow automatically
- Every 15 days: also prepares report data + newsletter draft
- Guardrail: branch protection on `main`, so the routine cannot publish on its own

## 4. Content and authority (founder-led)

- Data report every 15 days + newsletter. Issue #1: the 50-brand skincare audit (avg GEO 63, no A grades)
- Topic cluster: AI search visibility (GEO/AEO); 1 to 2 articles/week; refresh positions 8 to 20 first
- Listings: Product Hunt, G2, Capterra, There's An AI For That, Futurepedia, SaaSHub
- Journalist requests: Qwoted, Featured.com, Help a B2B Writer (2 to 3/week)
- Podcasts and guest posts in Indian D2C / marketing circles
- Identical company name, description, founder across LinkedIn, Crunchbase, X, site schema
- Founder decision: fake logos/testimonials stay for now. Grok not needed.

## 5. After the dry run (from 2026-10-11)

- Technical SEO: browser title on SPA page change, IndexNow on every deploy, GSC indexing requests,
  run ClerAEO on cleraeoai.com as a case study
- Existing post-dry-run list (Latest Feature Changes, evidence-based recommendations, Calendly)
- **Free signups: decide the model first.** Conflicts with the locked "hard paywall, no
  self-serve trial" ([[Pricing and Plans]]) and "design partners, not self-serve" ([[Launch Plan]]);
  it is Open Question #5. Options: A) free snapshot account (one visibility scan + GEO audit,
  then upgrade; **recommended**), B) 7-day no-card trial (clashes with the 2-week data ramp),
  C) free forever plan (not now). Use dry-run cost per scan to size it. Also raise the undecided
  Standard to Pro upgrade trigger.

## 6. Legal and payments (cheapest path)

Founder's brief: spend the least, no company needed yet, accept online payments, integrate vendors.
Not legal advice; confirm with a CA before filing anything.

**Recommendation: no company yet. Operate as a sole proprietor; Stripe first (invite), with a
Merchant of Record and Razorpay as fallbacks.**

| Path | Cost | Fits now? |
|---|---|---|
| **Sole proprietorship** (PAN + free Udyam registration + current account in trade name) | ~₹1,500 to 15,000 to set up; no ROC filings | **Yes** |
| One Person Company (OPC) | ~₹6,000 to 20,000 to register + ~₹6,000 to 12,000/yr (ROC filing, mandatory audit) | Later, if needed |
| Private Limited | Higher; needed for investors / Stripe Atlas-style setups | When raising money |

**Payments:**
- **Stripe India: request an invite as a sole proprietor (re-checked 2026-10-02).** Stripe's own
  support page: an **individual** account is allowed but is **domestic only** ("international
  transactions are not supported for individuals"); a **sole proprietorship** can do domestic AND
  exports. New Indian accounts are invite-only, with video KYC since 2026-01-01; approvals favour
  registered businesses and want a clear website. The app's billing is already built on Stripe
  (Standard/Pro prices + INR `currency_options`), so if the invite comes through there is little
  app work. Keep a Merchant of Record as the fallback if Stripe declines or stalls.
- **Merchant of Record for USD customers (Dodo Payments or Lemon Squeezy):** they are the legal
  seller, handle global sales tax, accept founders without a registered company, pay out to an
  Indian bank. Higher fees than Stripe, far less paperwork. Paddle is stricter for small Indian sellers.
- **Razorpay for Indian customers:** works with PAN + Aadhaar for unregistered/individual sellers.
  International payments on Razorpay need extra KYC (business proof, purpose code).
- **GST:** not mandatory below ₹20 lakh turnover. Once registered, file an LUT each financial year
  to export services without 18% IGST.

**Steps:**
- [ ] Current bank account in founder's name / trade name "ClerAEO"
- [ ] Udyam registration (free, online)
- [ ] Request a Stripe India invite as a sole proprietor (needs Udyam/GST proof + current account)
- [ ] Fallbacks: apply to a Merchant of Record (Dodo Payments) and Razorpay
- [ ] Claude: integrate the chosen vendor(s) into the app billing (after dry run; needs a plan)
- [ ] Claude: legal pages: real seller name, refund policy (vendors require one), DPDP Act 2023 wording
- [ ] Trademark "ClerAEO" in India, classes 42 and 35 (cheap; do when cash allows)
- [ ] IP assignment from anyone else who contributed code or content
- Later: Pvt Ltd when raising money or at scale

Sources (checked 2026-10-02): Stripe India invite-only and requirements
(support.stripe.com, stripe.com/docs/india-exports); Razorpay unregistered sellers and international
KYC (razorpay.com blog/docs); MoR options for Indian SaaS (dodopayments.com, comecero.com);
OPC vs proprietorship costs (registerkaro.in).

## Tomorrow (2026-10-03)

1. Google Workspace signup, then DNS records with Claude
2. Claim social handles, LinkedIn page, founder profile
3. 30-minute API setup with Claude guiding
4. Open a current account / Udyam; request Stripe invite; Dodo Payments + Razorpay as fallbacks
