import { readAccessTokenFromCookies } from "@/lib/auth-session";
import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/supabase/env";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/**
 * SECURITY: a JWT payload is attacker-controlled until its signature is
 * verified. Every path in this file verifies before returning a user, there
 * is deliberately no "decode locally and trust it" shortcut, because
 * getRequestUser() drives workspace-membership and billing authorization
 * across ~27 routes, so a forged `sub` would mean full cross-tenant access.
 *
 * Verification goes through supabase-js `getClaims()`, which validates
 * asymmetric (ES256/RS256) tokens locally against a cached JWKS and falls
 * back to an Auth-server round trip for symmetric (HS256) projects. That
 * keeps this correct whichever signing scheme the project uses.
 */

export interface RequestUser {
  id: string;
  email: string | null;
}

function readBearerToken(request?: Request): string {
  if (!request) return "";
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) return "";
  return authHeader.slice(7).trim();
}

let cachedVerifier: SupabaseClient | null = null;

/** Stateless client used only to verify tokens. */
function getVerifierClient(): SupabaseClient | null {
  if (cachedVerifier) return cachedVerifier;
  const url = getSupabaseUrl();
  const publishableKey = getSupabasePublishableKey();
  if (url && publishableKey) {
    cachedVerifier = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return cachedVerifier;
  }
  // No anon key configured, the service-role client verifies the supplied
  // token against the Auth server just as well.
  return getSupabaseAdmin();
}

/**
 * Verify an access token and return the user it identifies, or null.
 * Never returns a user for an unverified, expired, or non-user token.
 */
export async function verifyAccessToken(
  token: string
): Promise<RequestUser | null> {
  if (!token) return null;
  const client = getVerifierClient();
  if (!client) return null;

  try {
    const { data, error } = await client.auth.getClaims(token);
    if (error || !data?.claims) return null;

    const claims = data.claims as {
      sub?: string;
      email?: string;
      role?: string;
      iss?: string;
    };

    // Mandatory, never "check only if present". A missing claim is a failed
    // check, not a skipped one.
    if (!claims.sub) return null;
    if (claims.role !== "authenticated") return null;

    const expectedIssuer = `${getSupabaseUrl().replace(/\/$/, "")}/auth/v1`;
    if (claims.iss !== expectedIssuer) return null;

    return {
      id: String(claims.sub),
      email: typeof claims.email === "string" ? claims.email : null,
    };
  } catch {
    return null;
  }
}

export async function getRequestUser(
  request?: Request
): Promise<RequestUser | null> {
  // 1. Cookie session via @supabase/ssr. Verifies against the Auth server and
  //    transparently refreshes tokens that are close to expiry.
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (!error && user) {
      return { id: user.id, email: user.email ?? null };
    }
  } catch {
    // Auth client could not be constructed (e.g. anon key absent). Fall
    // through to explicit verification, never to an unverified path.
  }

  // 2. Bearer token (scripts, API clients), explicitly verified.
  const bearer = readBearerToken(request);
  if (bearer) {
    const user = await verifyAccessToken(bearer);
    if (user) return user;
  }

  // 3. Access token from the session cookie, explicitly verified. Covers the
  //    case where the ssr client could not initialise but a session exists.
  try {
    const cookieStore = await cookies();
    const token = readAccessTokenFromCookies(
      (name) => cookieStore.get(name)?.value
    );
    if (token) {
      const user = await verifyAccessToken(token);
      if (user) return user;
    }
  } catch {
    // No cookie store in this context.
  }

  return null;
}
