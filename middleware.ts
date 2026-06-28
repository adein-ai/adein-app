import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getUserFromAccessToken } from "@/lib/auth-server";
import { readAccessTokenFromCookies } from "@/lib/auth-session";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env";

const PROTECTED_PREFIXES = ["/app", "/onboarding"];

function resolveUserFromCookies(
  request: NextRequest
): { id: string; email: string | null } | null {
  const accessToken = readAccessTokenFromCookies(
    (name) => request.cookies.get(name)?.value
  );
  if (!accessToken) return null;
  return getUserFromAccessToken(accessToken);
}

export async function middleware(request: NextRequest) {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  const pathname = request.nextUrl.pathname;

  if (!url) {
    return NextResponse.next();
  }

  let user: { id: string; email: string | null } | null = null;
  let response = NextResponse.next({ request });

  if (anonKey) {
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    const {
      data: { user: supabaseUser },
    } = await supabase.auth.getUser();
    if (supabaseUser) {
      user = {
        id: supabaseUser.id,
        email: supabaseUser.email ?? null,
      };
    }
  }

  if (!user) {
    user = resolveUserFromCookies(request);
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthPage = pathname === "/auth" || pathname.startsWith("/auth/");

  if (isProtected && !user) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/auth";
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  if (isAuthPage && user) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/app";
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: ["/app/:path*", "/onboarding/:path*", "/auth/:path*"],
};
