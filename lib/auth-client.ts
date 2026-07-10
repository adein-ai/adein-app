import {
  getSupabaseAuthCookieKey,
  readAccessTokenFromCookies,
} from "@/lib/auth-session";

export function getApiBase(): string {
  const base =
    process.env.NEXT_PUBLIC_API_URL?.trim() ??
    process.env.NEXT_PUBLIC_VISIBILITY_API_URL?.trim() ??
    "";
  return base.replace(/\/$/, "");
}

const BACKEND_ROUTE_MAP: Record<string, string> = {
  "/api/workspace/me": "/v1/workspace/me",
  "/api/onboarding/complete": "/v1/onboarding/complete",
  "/api/workspace/prompts": "/v1/workspace/prompts",
  "/api/dashboard": "/v1/dashboard",
  "/api/scans/run-now": "/v1/scans/run-now",
};

function resolveBackendPath(input: string): string | null {
  const base = getApiBase();
  if (!base) return null;

  const url = new URL(input, "http://local");
  const mapped = BACKEND_ROUTE_MAP[url.pathname];
  if (!mapped) return null;
  return `${mapped}${url.search}`;
}

function readClientAccessToken(): string | null {
  if (typeof document === "undefined") return null;

  const getCookie = (name: string) => {
    const parts = document.cookie.split(";").map((part) => part.trim());
    for (const part of parts) {
      if (part.startsWith(`${name}=`)) {
        return decodeURIComponent(part.slice(name.length + 1));
      }
    }
    return undefined;
  };

  const fromSession = readAccessTokenFromCookies(getCookie);
  if (fromSession) return fromSession;

  try {
    const key = getSupabaseAuthCookieKey();
    return readAccessTokenFromCookies((name) => {
      if (name === key) return getCookie(name);
      return undefined;
    });
  } catch {
    return null;
  }
}

async function resolveAccessToken(): Promise<string | null> {
  const fromCookie = readClientAccessToken();
  if (fromCookie) return fromCookie;

  try {
    const { getSupabaseBrowser } = await import("@/lib/supabase/browser");
    const supabase = getSupabaseBrowser();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

/** @deprecated use getApiBase */
export function getVisibilityApiBase(): string {
  return getApiBase();
}

export async function apiFetch(
  input: string,
  init?: RequestInit
): Promise<Response> {
  const backendPath = resolveBackendPath(input);
  if (backendPath) {
    return backendApiFetch(backendPath, init);
  }

  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type") && init?.body) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(input, {
    ...init,
    credentials: "include",
    headers,
  });
}

export async function backendApiFetch(
  path: string,
  init?: RequestInit
): Promise<Response> {
  const base = getApiBase();
  const url = base ? `${base}${path}` : path;

  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type") && init?.body) {
    headers.set("Content-Type", "application/json");
  }

  if (base) {
    const token = await resolveAccessToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  return fetch(url, {
    ...init,
    credentials: base ? "omit" : "include",
    headers,
  });
}

/** @deprecated use backendApiFetch */
export const visibilityApiFetch = backendApiFetch;

export function redirectToAuth(): void {
  const next = encodeURIComponent(
    `${window.location.pathname}${window.location.search}`
  );
  window.location.assign(`/auth?next=${next}`);
}
