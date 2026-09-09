# Independent second-pass security / collector fix review

Reviewed working-tree corrections against `security-review.md`, concentrating on purchase reservation durability, restart behavior, fallback admission and market routing. No source edits in the security owner's areas, no network vendor calls or production writes.

Result: **no additional confirmed blocking defect found in these corrections**. Independently reran collector/oxylabs, run-lifecycle, spend-quota and round2-lifecycle tests: **79 passed, 0 failed**. Output: `round2-security-tests.log`.

Evidence inspected:

- Oxylabs result transport failures now remain pending before deadline; deadline partial delivery retains the available records.
- Per-prompt paid-operation keys reserve before submitting. Successful IDs are journalled before the next prompt POST. Existing uncertain reservations fail closed, so restarting cannot repeat an unknown purchase.
- Recovery of aggregate run-row loss reuses individual journal results. The adapter is invoked with one prompt per operation, so its all-empty response throws and retains the operation's hold.
- Unknown job slots block low-delivery fallback; accounting finalizes only answers whose known job IDs match the per-prompt journal entry. `mapSnapshotToJobs` preserves one output slot per submitted prompt, so the accounting loop's ID index remains aligned.
- SQL save-operation uses coalescing to preserve a stored result when accounting passes a null result; the recovery job ID is not erased when spend is recorded.
- Legacy bulk reservations are inspected before new per-prompt admission. A reserved legacy operation prevents new purchases; a ready legacy result can be replayed.
- Market propagates into route selection and vendor stamping. Tests exercise NZ routing to Bright Data rather than Oxylabs and preserve unsupported-engine rejection.

Limits: These are offline execution and source-review checks. Actual database locking/RLS behavior and hosted migration compatibility were not exercised here. Lost pre-fix vendor IDs cannot be recovered by code alone. Unknown purchases retain conservative holds and require operator reconciliation. This report supports the specific fix review and is not a production authorization.
