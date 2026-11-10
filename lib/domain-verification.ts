import { safeFetch } from "@/lib/net/safe-url";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createHash, randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";

/**
 * Domain-ownership verification.
 *
 * Without this, any user could enter someone else's domain and have us crawl
 * it, consuming their bandwidth from our IP and exposing us as an abuse
 * vector. Onboarding stays frictionless (you can complete setup unverified),
 * but every feature that FETCHES the customer's site requires verification.
 *
 * Two methods, both standard: a DNS TXT record, or a meta tag on the
 * homepage. The token is derived per workspace and is stable across checks.
 */

export const TXT_RECORD_PREFIX = "adein-verification=";
export const META_TAG_NAME = "adein-verification";
/** Names issued before the 2026-11 rename. Still accepted so a customer who
 *  already added the old record or tag stays verified. */
const LEGACY_TXT_RECORD_PREFIX = "cleraeo-verification=";
const LEGACY_META_TAG_NAME = "cleraeo-verification";

export interface DomainVerificationState {
  websiteUrl: string;
  domain: string;
  token: string;
  /** True only when the stored proof matches the current host. */
  verified: boolean;
  verifiedAt: string | null;
  verifiedHost: string | null;
  method: string | null;
  dnsRecord: string;
  metaTag: string;
}

function tokenFor(workspaceId: string, existing?: string | null): string {
  if (existing) return existing;
  // Deterministic per workspace so the instructions never change under the
  // user mid-setup, with random salt at first generation.
  return createHash("sha256")
    .update(`${workspaceId}:${randomBytes(16).toString("hex")}`)
    .digest("hex")
    .slice(0, 32);
}

export function domainOf(websiteUrl: string): string {
  try {
    return new URL(websiteUrl).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

export async function getVerificationState(
  workspaceId: string
): Promise<DomainVerificationState | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("brand_profiles")
    .select(
      "website_url, domain_verification_token, domain_verified_at, domain_verification_method, domain_verified_host"
    )
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error || !data) return null;

  const websiteUrl = String(data.website_url ?? "");
  let token = data.domain_verification_token as string | null;
  if (!token) {
    token = tokenFor(workspaceId);
    await supabase
      .from("brand_profiles")
      .update({ domain_verification_token: token })
      .eq("workspace_id", workspaceId);
  }

  return {
    websiteUrl,
    domain: domainOf(websiteUrl),
    token,
    // Report verified only when the proof belongs to the host on file, so the
    // UI can never show "verified" while the audit gate refuses.
    verified:
      Boolean(data.domain_verified_at) &&
      String(data.domain_verified_host ?? "").toLowerCase() ===
        domainOf(websiteUrl),
    verifiedAt: data.domain_verified_at ? String(data.domain_verified_at) : null,
    verifiedHost: data.domain_verified_host
      ? String(data.domain_verified_host).toLowerCase()
      : null,
    method: data.domain_verification_method
      ? String(data.domain_verification_method)
      : null,
    dnsRecord: `${TXT_RECORD_PREFIX}${token}`,
    metaTag: `<meta name="${META_TAG_NAME}" content="${token}" />`,
  };
}

/** True when this workspace may have its own site fetched.
    The proof is per HOST, not a boolean: any path that rewrites website_url
    without clearing the flag (onboarding re-submit, a race) still fails here
    because the stored host no longer matches the site we would crawl. */
export async function isDomainVerified(workspaceId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  const { data, error } = await supabase
    .from("brand_profiles")
    .select("domain_verified_at, domain_verified_host, website_url")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  // Fail CLOSED: an unreadable gate must never authorize crawling someone
  // else's site. A failed audit is recoverable; an unauthorized fetch is not.
  if (error || !data) return false;
  if (!data.domain_verified_at) return false;

  const verifiedHost = String(data.domain_verified_host ?? "").toLowerCase();
  const currentHost = domainOf(String(data.website_url ?? ""));
  if (!verifiedHost || !currentHost) return false;
  return verifiedHost === currentHost;
}

async function checkDnsTxt(domain: string, token: string): Promise<boolean> {
  try {
    const records = await resolveTxt(domain);
    return records
      .map((parts) => parts.join("").trim())
      .some((value) => value === `${TXT_RECORD_PREFIX}${token}` || value === `${LEGACY_TXT_RECORD_PREFIX}${token}`);
  } catch {
    return false;
  }
}

async function checkMetaTag(websiteUrl: string, token: string): Promise<boolean> {
  try {
    const res = await safeFetch(websiteUrl, {
      timeoutMs: 10_000,
      headers: { "User-Agent": "Adein-verification/1.0", Accept: "text/html" },
    });
    if (!res.ok) return false;
    const html = (await res.text()).slice(0, 200_000);
    return [META_TAG_NAME, LEGACY_META_TAG_NAME].some((name) => {
      const pattern = new RegExp(`<meta[^>]+name=["']${name}["'][^>]+content=["']${token}["']`, "i");
      const reversed = new RegExp(`<meta[^>]+content=["']${token}["'][^>]+name=["']${name}["']`, "i");
      return pattern.test(html) || reversed.test(html);
    });
  } catch {
    return false;
  }
}

export async function verifyDomain(
  workspaceId: string
): Promise<{ verified: boolean; method?: string; error?: string }> {
  const state = await getVerificationState(workspaceId);
  if (!state) return { verified: false, error: "Brand profile not found" };
  // Short-circuit ONLY when the stored proof still matches the current host.
  // A row verified before host-binding (or repointed since) must re-check,
  // otherwise it claims success while the audit gate keeps refusing.
  if (state.verified && state.verifiedHost && state.verifiedHost === state.domain) {
    return { verified: true, method: state.method ?? undefined };
  }
  if (!state.domain) {
    return { verified: false, error: "No website URL on file" };
  }

  const [dnsOk, metaOk] = await Promise.all([
    checkDnsTxt(state.domain, state.token),
    checkMetaTag(state.websiteUrl, state.token),
  ]);
  const method = dnsOk ? "dns_txt" : metaOk ? "meta_tag" : null;
  if (!method) {
    return {
      verified: false,
      error:
        "We couldn't find the verification record yet. DNS changes can take a few minutes to propagate.",
    };
  }

  const supabase = getSupabaseAdmin();
  // TOCTOU guard: the checks above ran against state.websiteUrl. If the profile
  // was repointed at another site while they were in flight, this update must
  // not land, the proof belongs to the domain we actually checked.
  const { data: written, error: writeError } = await supabase
    ?.from("brand_profiles")
    .update({
      domain_verified_at: new Date().toISOString(),
      domain_verification_method: method,
      domain_verified_host: state.domain,
    })
    .eq("workspace_id", workspaceId)
    .eq("website_url", state.websiteUrl)
    .select("workspace_id") ?? { data: null, error: null };

  if (writeError) {
    return { verified: false, error: "Could not save the verification result." };
  }
  if (!written || written.length === 0) {
    return {
      verified: false,
      error: "The website changed while we were checking, try verifying again.",
    };
  }

  return { verified: true, method };
}
