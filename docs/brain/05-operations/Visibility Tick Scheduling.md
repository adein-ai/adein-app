# Visibility tick scheduling

> **Status 2026-09-11: not scheduled.** pg_cron, pg_net and the Vault secret
> `visibility_tick_secret` are in place, but no job exists. The founder is checking with their
> team whether Oxylabs callbacks could replace polling, and a per-brand spend cap comes first.
> See `HANDOFF-2026-09-11.md` at the repo root.

**The tick is not in `vercel.json`.** If you are looking for it there, this note is why.

## What the tick is

`/api/cron/visibility-tick` is the v3 pipeline's entire execution engine, not a health check.
Each invocation:

| Run state | What happens |
|---|---|
| `queued` | prompts are submitted to the vendor |
| `submitted` | the vendor is **polled**, answers pulled, analysed, scored |
| stale lock (>15 min) | a run abandoned by a dead worker is resumed |

plus: creates the day's batches from 06:00 UTC, flushes the paid-spend journal, publishes
headlines, resolves verification holds, and raises fleet alerts.

It is deliberately self-throttling — `TICK_BUDGET_MS = 40_000`, `TICK_OPEN_RUN_LIMIT = 25`,
`TICK_QUEUED_RUN_LIMIT = 50` — so it is built to be called **often and do a little**, never
rarely and do a lot. Throughput is runs-per-tick × ticks-per-hour.

## Why the cadence is not negotiable

Since Bright Data was dropped (2026-09-10), **no vendor pushes to us**. Bright Data was the only
webhook caller; Oxylabs is polled. So every collector answer now arrives only because a tick went
and fetched it.

`COLLECTOR_SCHEDULED_WINDOW_MINUTES = 30`. A scheduled collector run that is not polled within
30 minutes of submission is marked `expired`. At a daily cadence:

- 06:00 batch created, prompts submitted to Oxylabs
- 06:30 deadline passes, nothing has polled
- next day the tick finds it 23.5 h late and expires it

You pay Oxylabs for answers that are then discarded, every day. The product does not function.

## Why not Vercel cron

Vercel's **Hobby** plan caps cron jobs at once per day; more frequent expressions *fail the
deployment*, they do not merely degrade. Pro allows once per minute.

The project is on Hobby as of 2026-09-10, by decision: prove the pipeline works, then upgrade.
GitHub Actions was rejected as the alternative — the repo is private and the free tier is
2000 minutes/month, which a 5-minute schedule exhausts in under a week.

## What actually drives it

`pg_cron` + `pg_net`, inside the Supabase project (`ycgzmcqzgkpupfjjqfbz`). Minute resolution,
no external service, no CI minutes, no extra account, and it lives in the same infrastructure as
the data it advances.

The bearer token is read from Supabase Vault at call time, never stored in the job definition —
`cron.job` is readable and a plaintext token there would be exposed.

Verify it is alive:

```sql
select jobid, jobname, schedule, active from cron.job;
select jobid, status, start_time, end_time from cron.job_run_details order by start_time desc limit 10;
```

`/api/cron/collect-samples` stays in `vercel.json` — daily is allowed on Hobby.

## Reverting to Vercel cron after upgrading to Pro

1. Add back to `vercel.json`:
   `{ "path": "/api/cron/visibility-tick", "schedule": "*/5 * * * *" }`
2. Unschedule the pg_cron job: `select cron.unschedule('visibility-tick');`
3. Confirm `CRON_SECRET` is set in Vercel Production — that is the name Vercel's own scheduler
   sends. The route accepts either it or `VISIBILITY_CRON_SECRET`.

Do **both** steps. Running the Vercel cron and pg_cron together is not harmful (the tick takes
per-run locks and concurrent ticks skip locked runs) but it doubles the invocations for nothing.

Related: [[Visibility v3 Pipeline]], [[Maintenance Runbook]], [[Environment and Secrets]].
