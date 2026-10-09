# ClerAEO MCP Server (parked plan, V1.5)

Status: PLANNED, NOT SCHEDULED. Nothing is built. Do not start before the V1.5 gate below is cleared.

## 1. Why

Peec exposes its tracked data through an MCP server + API, and customers build their own agentic workflows in Claude, Cursor and n8n on top of it. That is cheap to build, keeps the vendor neutral, and makes the product sticky for power users and agencies. ClerAEO already computes everything an agent would want (visibility, SoV, citations, recommendations, briefs). An MCP server turns ClerAEO into the measurement layer inside the customer's own agents, and gives agencies (e.g. Unveilr-type GEO agencies) a neutral scorecard to plug in.

## 2. Gate before any work (standing rules)

- Decide the Standard to Pro upgrade trigger first. Recommendation: MCP access is Pro (or an add-on), Standard gets read-only dashboard only.
- Raise the parked V1.2/V1.5 deferred items with the founder before building.
- Dry run must be finished (Oct 11) and the v3 headline numbers trusted. An MCP server must never serve primed or unverified numbers.

## 3. Scope of v1 (read-only)

Read-only tools only. No tool may trigger paid work (scans, audits, briefs) in v1. That avoids spend surprises and abuse.

**Tools**

- **list_brands**: workspaces/brands the token can see.
- **get_visibility**: headline mention rate + closed SoV for a brand, per engine, for a date range. Source: published headlines only (visibility_published_headlines / daily_visibility_snapshots), never raw unverified runs.
- **get_visibility_trend**: daily series for charts.
- **get_prompt_results**: per-prompt mention / position / engine, with collection_method on every row (series never mixed).
- **get_competitors**: competitor list + SoV (reuse exported sovPct, one formula).
- **get_citations**: cited domains/pages per engine and prompt (scan_citations, citation_page_checks).
- **get_recommendations**: open opportunities from the Recommendation Engine, ranked.
- **get_brief**: return an already generated, cached brief only. Never generates.
- **get_geo_audit**: latest audit summary for the brand site.

**Resources (optional)**: brand profile / Brand Kit as read-only context.

**Prompts (optional)**: "Weekly visibility summary", "What to fix first", packaged as MCP prompts.

## 4. v2 (later, metered)

Write tools behind requireEntitlement + llm_spend_events caps: run_scan (respect per-brand cap and dry-run rules), generate_brief, create_task, add_prompt (prompt mix limits apply). Each call returns 402 subscription_required the same way the app does.

## 5. Architecture

- Remote MCP server, Streamable HTTP transport, hosted as a route in the existing Next.js app (e.g. /api/mcp) on Vercel. One codebase, same Supabase, same entitlement logic.
- Tool handlers call the same lib/ functions the dashboard uses. No second copy of any formula.
- Supabase queries run as the token's workspace with RLS, never with the service role.
- Response shape: small JSON, numbers with units and date range, plus a "methodology" note (neutral scan, engines, sample size) so agents do not over-claim.

## 6. Auth

- Phase 1: per-workspace API keys created by owner/admin in Settings. Stored hashed, shown once, revocable, scoped (read), last-used timestamp. New table: mcp_api_keys.
- Phase 2: OAuth 2.1 (MCP auth spec) so Claude.ai / ChatGPT connectors can connect without pasting keys.
- Locked or unpaid workspace: tools return a clear access error, same access_state precedence (paid > manual trial > grace > locked).

## 7. Limits and safety

- Rate limit per key (reuse rate_limits table).
- Log every call (new mcp_call_events: key, tool, workspace, latency, status). No prompt answer bodies in logs.
- Tool outputs are data. Raw AI answers can contain injected text, so return them only on an explicit tool, truncated and clearly labelled as third-party content.
- Never expose Stripe IDs, other workspaces, admin settings or dry-run accounts.

## 8. Cost

Read-only v1 has no LLM cost: database reads + Vercel function time only. Expected near zero at launch volumes. Add a line to docs/costing/EXPENDITURES.md when built. v2 write tools inherit the existing caps.

## 9. Build order (estimate ~1 to 1.5 weeks)

1. mcp_api_keys + mcp_call_events migrations, Settings UI for keys.
2. /api/mcp route with MCP TypeScript SDK, auth middleware, 3 tools (list_brands, get_visibility, get_recommendations).
3. Remaining read tools, rate limiting, logging.
4. Test with Claude Desktop, Cursor and n8n MCP client. Adversarial review per verification standard (cross-workspace access, revoked key, locked workspace, injected text in answers).
5. Docs page on the marketing site + a ready-made "agent skill" (like the community Peec MCP skill) so users get good results on day one.

## 10. Open decisions for the founder

- Pro-only, add-on price, or all paid plans?
- Agency multi-client keys (one key, many workspaces) in v1 or later?
- Expose raw AI answers at all, or aggregates only?
- Launch with API keys only, or wait for OAuth to list in the Claude / ChatGPT connector directories?
