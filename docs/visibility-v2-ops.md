# Visibility V2 Operations Runbook

## Score versioning

- `score_version` column on scans, snapshots, and samples
- Migration cutoff: v2 starts at first sample after `VISIBILITY_V2_CUTOFF_DATE` (env, ISO date)
- Trend charts filter by matching `score_version`

## Scheduler

- Slots: `morning` (06:00 UTC), `evening` (18:00 UTC)
- Idempotency key: `(workspace_id, prompt_text, platform, sample_date, sample_slot)`
- Retries: 3 attempts with exponential backoff (1s, 2s, 4s cap 30s)
- Failures logged to `visibility_sample_failures` for replay

## Replay

1. Query failures for date range
2. Re-run collector for affected workspace/prompt/platform/slot
3. Upsert samples (dedupe via unique constraint)

## Rollback

1. Set `VISIBILITY_V2_ENABLED=false`
2. Dashboard reads legacy scan-based path
3. Sample collection can continue without affecting displayed score

## SLOs

| Metric | Target | Alert |
|--------|--------|-------|
| Sampling completion rate | ≥ 98% per slot | < 95% |
| Aggregation p95 latency | < 500ms | > 2s |
| Data freshness lag | < 4h | > 8h |
| Sample write error rate | < 0.5% | > 2% |

## Cost guardrails

- `VISIBILITY_MONTHLY_CALL_BUDGET` per workspace (default 4500)
- Per-provider concurrency from env (`OPENAI_CONCURRENCY`, etc.)
- Hard stop when budget exceeded; log and skip remaining samples

## On-call actions

- **High failure rate**: check provider status, verify API keys, replay failed slots
- **Stale dashboard**: verify cron endpoint, check `visibility_samples` freshness
- **Score drift**: compare v1 vs v2 in shadow mode before rollback decision
