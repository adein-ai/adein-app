# UI -> backend handoff, round 2

1. lib/visibility/v3/alerts.ts: TENANT_CONTEXT_KEYS is still a module-local `const ... = new Set([...])` (line 22), not exported. alerts-admin.ts keeps its own local list (`TENANT_CONTEXT_KEYS`, line 42) until a shared export lands. When you export it, please make it cover the union of both lists: workspaceId, workspace_id, workspaceSlug, workspace_slug, workspaceName, workspaceUsd, brandName. alerts-admin.ts will then import it and drop the local array.
