import {
  createChunks,
  stringFromBase64URL,
  stringToBase64URL,
} from "@supabase/ssr/dist/module/utils/index.js";
import type { NextResponse } from "next/server";
import { getSupabaseAuthApiKey, getSupabaseUrl } from "@/lib/supabase/env";

const BASE64_PREFIX = "base64-";

export interface SupabaseSessionPayload {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
  token_type?: string;
  user?: unknown;
}

export function getSupabaseAuthCookieKey(): string {
  const url = getSupabaseUrl();
  const ref = new URL(url).hostname.split(".")[0];
  return `sb-${ref}-auth-token`;
}

function decodeSessionValue(value: string): SupabaseSessionPayload | null {
  let decoded = value;
  if (decoded.startsWith(BASE64_PREFIX)) {
    decoded = stringFromBase64URL(decoded.slice(BASE64_PREFIX.length));
  } else {
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      // keep raw value
    }
  }

  try {
    return JSON.parse(decoded) as SupabaseSessionPayload;
  } catch {
    return null;
  }
}

export function readSessionFromCookies(
  getCookie: (name: string) => string | undefined
): SupabaseSessionPayload | null {
  const key = getSupabaseAuthCookieKey();
  let value = getCookie(key);

  if (!value) {
    const chunks: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      const chunk = getCookie(`${key}.${i}`);
      if (!chunk) break;
      chunks.push(chunk);
    }
    if (chunks.length > 0) {
      value = chunks.join("");
    }
  }

  if (!value) return null;
  return decodeSessionValue(value);
}

export function readAccessTokenFromCookies(
  getCookie: (name: string) => string | undefined
): string | null {
  const session = readSessionFromCookies(getCookie);
  return session?.access_token ?? null;
}

export function applySessionToResponse(
  response: NextResponse,
  session: SupabaseSessionPayload
): void {
  const key = getSupabaseAuthCookieKey();
  const encoded = BASE64_PREFIX + stringToBase64URL(JSON.stringify(session));
  const chunks = createChunks(key, encoded);

  for (const { name, value } of chunks) {
    response.cookies.set(name, value, {
      path: "/",
      sameSite: "lax",
      // SECURITY: the payload holds the refresh token, which is long-lived —
      // JS-readable cookies would turn any XSS into durable account takeover.
      // Same-origin API calls use credentials:"include", so the browser sends
      // this automatically without JS ever reading it.
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 400 * 24 * 60 * 60,
    });
  }
}

export function clearSessionCookies(response: NextResponse): void {
  const key = getSupabaseAuthCookieKey();
  response.cookies.set(key, "", { path: "/", maxAge: 0 });
  for (let i = 0; i < 10; i += 1) {
    response.cookies.set(`${key}.${i}`, "", { path: "/", maxAge: 0 });
  }
}

function formatAuthError(payload: {
  error_description?: string;
  msg?: string;
  error_code?: string;
}): string {
  const raw =
    payload.error_description?.trim() ||
    payload.msg?.trim() ||
    "Invalid email or password";

  if (
    payload.error_code === "invalid_credentials" ||
    /invalid login credentials/i.test(raw)
  ) {
    return "Invalid email or password";
  }

  return raw;
}

export async function passwordGrantSignIn(
  email: string,
  password: string
): Promise<SupabaseSessionPayload> {
  const url = getSupabaseUrl() || process.env.SUPABASE_URL?.trim();
  const apiKey = getSupabaseAuthApiKey();
  if (!url || !apiKey) {
    throw new Error("Supabase auth is not configured");
  }

  const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  const payload = (await response.json()) as SupabaseSessionPayload & {
    error_description?: string;
    msg?: string;
    error_code?: string;
  };

  if (!response.ok || !payload.access_token) {
    throw new Error(formatAuthError(payload));
  }

  return payload;
}
