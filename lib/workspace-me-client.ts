// One /api/workspace/me read shared by every dashboard component. The dashboard shell and several
// panels each needed one field (slug, prompt quota, engine list) and fetched the whole thing on
// mount, so opening a page sent the same request 3-5 times; each one recomputes plan access and
// the free-scan state on the server. Concurrent callers now share one request, and an answer is
// reused for a short while. `fresh: true` (after a scan starts or settles) always asks the server.
import { apiFetch } from "@/lib/auth-client";

export interface WorkspaceMeResult {
  ok: boolean;
  status: number;
  /** Parsed body; {} when the body was not JSON. */
  data: Record<string, unknown>;
}

const TTL_MS = 15_000;
let inflight: Promise<WorkspaceMeResult> | null = null;
let cached: { at: number; result: WorkspaceMeResult } | null = null;
// Only the newest request may write the cache: a slower, older answer must not replace a fresh one.
let latestSeq = 0;

async function load(): Promise<WorkspaceMeResult> {
  const res = await apiFetch("/api/workspace/me");
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data: data && typeof data === "object" ? data : {} };
}

export function fetchWorkspaceMe(options: { fresh?: boolean } = {}): Promise<WorkspaceMeResult> {
  if (!options.fresh && cached && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached.result);
  if (!options.fresh && inflight) return inflight;
  const seq = ++latestSeq;
  const request = load()
    .then((result) => {
      // Only a good answer is reused; an error or a signed-out answer is asked again next time.
      if (seq === latestSeq) cached = result.ok ? { at: Date.now(), result } : null;
      return result;
    })
    .finally(() => {
      if (inflight === request) inflight = null;
    });
  inflight = request;
  return request;
}

/** Drop the cached answer (sign-out, workspace change). */
export function clearWorkspaceMeCache(): void {
  cached = null;
  inflight = null;
  latestSeq += 1;
}
