import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { readAccessTokenFromCookies } from "@/lib/auth-session";
import { getSupabaseUrl } from "@/lib/supabase/env";
import { cookies } from "next/headers";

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

interface JwtPayload {
  sub?: string;
  email?: string;
  exp?: number;
  iss?: string;
  role?: string;
}

function decodeAccessToken(token: string): JwtPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
    return JSON.parse(Buffer.from(padded, "base64").toString("utf8")) as JwtPayload;
  } catch {
    return null;
  }
}

export function getUserFromAccessToken(token: string): RequestUser | null {
  const payload = decodeAccessToken(token);
  if (!payload?.sub) return null;

  const exp = payload.exp ?? 0;
  if (exp > 0 && exp * 1000 <= Date.now()) return null;

  const expectedIssuer = `${getSupabaseUrl().replace(/\/$/, "")}/auth/v1`;
  if (payload.iss && payload.iss !== expectedIssuer) return null;
  if (payload.role && payload.role !== "authenticated") return null;

  return {
    id: payload.sub,
    email: typeof payload.email === "string" ? payload.email : null,
  };
}

async function getUserFromBearer(token: string): Promise<RequestUser | null> {
  const localUser = getUserFromAccessToken(token);
  if (localUser) return localUser;

  const supabase = getSupabaseAdmin();
  if (!supabase || !token) return null;

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (!error && data.user) {
      return {
        id: data.user.id,
        email: data.user.email ?? null,
      };
    }
  } catch {
    return null;
  }

  return null;
}

export async function getRequestUser(
  request?: Request
): Promise<RequestUser | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (!error && user) {
      return {
        id: user.id,
        email: user.email ?? null,
      };
    }
  } catch {
    // fall through to cookie or bearer token
  }

  try {
    const cookieStore = await cookies();
    const accessToken = readAccessTokenFromCookies((name) =>
      cookieStore.get(name)?.value
    );
    if (accessToken) {
      const user = getUserFromAccessToken(accessToken);
      if (user) return user;
    }
  } catch {
    // fall through to bearer token
  }

  const token = readBearerToken(request);
  if (!token) return null;
  return getUserFromBearer(token);
}
