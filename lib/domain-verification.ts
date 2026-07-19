import { safeFetch } from "@/lib/net/safe-url";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createHash, randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";

/**
 * Domain-ownership verification.
 *
 * Without this, any user could enter someone else's domain and have us crawl
 * it — consuming their bandwidth from our IP and exposing us as an abuse
 * vector. Onboarding stays frictionless (you can complete setup unverified),
 * but every feature that FETCHES the customer's site requires verification.
 *
 * Two methods, both standard: a DNS TXT record, or a meta tag on the
 * homepage. The token is derived per workspace and is stable across checks.
 */

export const TXT_RECORD_PREFIX = "cleraeo-verification=";
export const META_TAG_NAME = "cleraeo-verification";

export interface DomainVerificationState {
  websiteUrl: string;
  domain: string;
  token: string;
  verified: boolean;
  verifiedAt: string | null;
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
      "website_url, domain_verification_token, domain_verified_at, domain_verification_method"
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
    verified: Boolean(data.domain_verified_at),
    verifiedAt: data.domain_verified_at ? String(data.domain_verified_at) : null,
    method: data.domain_verification_method
      ? String(data.domain_verification_method)
      : null,
    dnsRecord: `${TXT_RECORD_PREFIX}${token}`,
    metaTag: `<meta name="${META_TAG_NAME}" content="${token}" />`,
  };
}

/** True when this workspace may have its own site fetched. */
export async function isDomainVerified(workspaceId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  const { data, error } = await supabase
    .from("brand_profiles")
    .select("domain_verified_at")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  // Pre-migration (column missing) we fail OPEN so existing installs keep
  // working; once the migration lands this is a real gate.
  if (error) return true;
  return Boolean(data?.domain_verified_at);
}

async function checkDnsTxt(domain: string, token: string): Promise<boolean> {
  try {
    const records = await resolveTxt(domain);
    return records
      .map((parts) => parts.join("").trim())
      .some((value) => value === `${TXT_RECORD_PREFIX}${token}`);
  } catch {
    return false;
  }
}

async function checkMetaTag(websiteUrl: string, token: string): Promise<boolean> {
  try {
    const res = await safeFetch(websiteUrl, {
      timeoutMs: 10_000,
      headers: { "User-Agent": "ClerAEO-verification/1.0", Accept: "text/html" },
    });
    if (!res.ok) return false;
    const html = (await res.text()).slice(0, 200_000);
    const pattern = new RegExp(
      `<meta[^>]+name=["']${META_TAG_NAME}["'][^>]+content=["']${token}["']`,
      "i"
    );
    const reversed = new RegExp(
      `<meta[^>]+content=["']${token}["'][^>]+name=["']${META_TAG_NAME}["']`,
      "i"
    );
    return pattern.test(html) || reversed.test(html);
  } catch {
    return false;
  }
}

export async function verifyDomain(
  workspaceId: string
): Promise<{ verified: boolean; method?: string; error?: string }> {
  const state = await getVerificationState(workspaceId);
  if (!state) return { verified: false, error: "Brand profile not found" };
  if (state.verified) {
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
  await supabase
    ?.from("brand_profiles")
    .update({
      domain_verified_at: new Date().toISOString(),
      domain_verification_method: method,
    })
    .eq("workspace_id", workspaceId);

  return { verified: true, method };
}
