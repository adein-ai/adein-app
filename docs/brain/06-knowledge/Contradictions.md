# Contradictions

## 2026-09-11

- [[Change History]] 2026-09-10 says "Ledger now 31, matching the 31 files". Production now has
  33; the repo still has 31 files. The later count wins.
- [[Visibility Tick Scheduling]] says the 5-minute cadence "is not negotiable". It is under review
  pending the Oxylabs callback question, and holds only while Oxylabs is polled.
- Code comments (`lib/visibility/v3/kill-switch.ts:1`, `app/auth/page.tsx`) refer to "the admin
  panel". There is none yet.

## 2026-09-08 — Decimal places: the founder's ruling supersedes the analysis note

[[Scan v3 Scoring and Noise]] section 9 argues for **one** decimal place, on the grounds that at
~360 answers the smallest possible move is 0.28 points, so a second decimal can never change on
its own and reads as false precision.

The founder ruled **two** decimal places, explicitly as a presentation choice and not a precision
claim. Two decimals are implemented. The analysis note's objection is recorded here rather than
deleted, because it is a real argument and the shipped UI mitigates it by printing the answer
count and the period next to every figure.

**Resolved by founder instruction 2026-09-08. No further decision needed.**


## 2026-09-07 — Verification scope supersedes earlier plan

The earlier 80-prompt/seven-engine/Pro stress plan and separate three-day canary observation are superseded by the founder's two-account Standard-plus-Claude test and subsequent 14-day dry run. Local Supabase was used because a chargeable hosted branch was not authorized. Full fake-vendor concurrency covers 30 prompts per engine; live tests use seven configured prompts and accelerated scheduled slices to minimize spending. These are different evidence levels and must not be described as a completed hosted full-volume stress test.


Conflicts found between sources during the 2026-08-05 vault build. **Flagged for human review,
not silently resolved.** Resolve one, and record the resolution in [[Decision Log]] before
deleting its entry here.

---

### 1. Engine count: 4 or 5? ⚠️ **needs a decision before launch copy is final**

- `DECISION_LOG.md` **FR-2**: V1 = **4 engines**, Copilot dropped (no API, scraping risk).
- `PROJECT_MEMORY.md` and much older copy: **5 LLMs including Copilot**.
- `UI_Fixes.md` 2026-07-28: a **Copilot tile was added** to Integrations *"matching the 'all
  5 LLMs' promise"*.
- Code reality: `getTrackedPlatforms()` returns **enabled** platforms only, and the B3 bug was
  caused by counting 5 roster platforms when 2 were connected.

**Impact:** marketing claims, the integrations page, and `llmCoverage` all depend on the answer.
Claiming 5 while sampling 4 is exactly the kind of thing an adversarial reviewer would catch
publicly. → [[Product Overview]], [[Visibility Score]]

---

### 2. Prompt quotas: 15/30 or 20/40?

- `DECISION_LOG.md` P3–P4 and `PROJECT_MEMORY.md`: Standard **15**, Pro **30**.
- `lib/plan.ts`, `onboarding/README.md`, the design-system sidebar spec: Standard **20**, Pro **40**.

**The code is what customers experience (20/40).** The planning docs and any pricing copy
derived from them are wrong. → [[Pricing and Plans]]

---

### 3. Margin table: EXPENDITURES contradicts FR-3

- `docs/costing/EXPENDITURES.md` still shows Standard $5.50 cost / **81% margin** under
  "Reference — per-brand running economics".
- **FR-3** explicitly calls those numbers fiction and replaces them.

**Fix:** delete or annotate that table in EXPENDITURES. → [[Cost Economics]]

---

### 4. Supabase project ID: three different values

- Feature READMEs (onboarding, competitor-analysis): `szpramiskmycrjhawvzw` — **does not exist**.
- Actual active project: `ycgzmcqzgkpupfjjqfbz` (us-west-2). ✅
- A second project literally named "ClerAEO": `znhtousavyecdkkuooys` (Tokyo) — **INACTIVE**.

**Risk:** someone follows a README and pastes SQL into the wrong project, or reactivates the
Tokyo one. → [[Database Schema]]

---

### 5. "Migrations pending" — resolved but still written everywhere

Every feature README says migrations are waiting in an "apply-at-the-end pile" (3rd of 3,
4th of 4 … 10th), and Claude's memory said "3 migrations pending".
**All 27 are applied** — verified live 2026-08-05. Every such note is stale.

---

### 6. Stack: planned vs built

`DECISION_LOG.md` P11–P14 lock a Python/FastAPI recommender microservice, BullMQ/Redis
orchestration, pgvector and Playwright. **None shipped.** The recommender is deterministic
TypeScript in-process, jobs run on Vercel cron, embeddings come from an API, crawling is plain
fetch behind a seam.

The built architecture is simpler and cheaper — the decision log just never recorded the change.
→ [[System Architecture]]

---

### 7. The Go API at `services/api`

Every chunk README notes "Go API parity — Next.js only; Go port tracked separately", and the Go
service still holds the **old contract and the 10-prompt cap**. It is disabled via an unset
`NEXT_PUBLIC_API_URL`, and `package.json` still has `api` / `api:test` scripts.

**Open question:** is this being ported, or should it be deleted? Dead code with a live build
script is a trap. → [[Open Questions]]

---

### 8. `PROJECT_MEMORY.md` describes a project that no longer exists

It says clusters 2–6 are "NOT STARTED", engineering is "NOT STARTED", and instructs pasting the
file into new chats as context. Following it would actively mislead. It also duplicates a
now-diverged copy at `~/Claude Code/ClerAEO/PROJECT_MEMORY.md`.

**Recommend:** move to an archive folder with a header saying it's historical.

---

### 9. Screenshot paths in READMEs point to the wrong folder

READMEs reference `docs/Feature Plans/screenshots/*.png`. The files actually live in
`product-docs/docs/Feature Plans/screenshots/`. All 12 exist — nothing is lost, the paths are
just wrong. Copies now also live in this vault → [[Screenshots]].

---
*Found 2026-08-05 during the vault build.*


## Added 2026-09-07

- [[Pricing Discussion]] section 9 still says "Claude model-only at +$9 (labelled no search)" on Standard. **Superseded** by the founder correction in the approved scan plan (2026-09-07): Claude is one configuration everywhere, grounded with `max_uses` 1, Batch API on scheduled runs; model-only Claude is removed from the product. The code (`lib/visibility/v3/plans.ts`, `engines/anthropic.ts`) follows the plan.
- Older notes and `HANDOFF-fix-batch.md` reference `lib/openai.ts`, `lib/anthropic.ts`, `lib/scan.ts`, `lib/llm/run-platform-scan.ts`, `lib/visibility/collector.ts`, `/api/scan`. On `feature/scan-v3` these files are deleted; `lib/visibility/adapters.ts` keeps only the legacy read bridge.
- `lib/plan.ts` quotas are now 30 / 80 prompts (were 20 / 40); any note quoting 20 / 40 is stale once the branch merges.
