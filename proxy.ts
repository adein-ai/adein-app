import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/supabase/env";

const PROTECTED_PREFIXES = ["/app", "/onboarding"];

// SECURITY: this proxy gates navigation only — it must never accept an
// unverified token. The session below is verified by the Auth server; if it
// cannot be verified the request is treated as signed out (fail closed).
// Data access is separately gated by getRequestUser() in every API route.

export async function proxy(request: NextRequest) {
  const url = getSupabaseUrl();
  const publishableKey = getSupabasePublishableKey();
  const pathname = request.nextUrl.pathname;

  if (!url) {
    return NextResponse.next();
  }

  let user: { id: string; email: string | null } | null = null;
  let response = NextResponse.next({ request });

  if (publishableKey) {
    const supabase = createServerClient(url, publishableKey, {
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

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthBypass =
    pathname === "/auth/callback" || pathname === "/auth/reset-password";
  const isAuthPage =
    !isAuthBypass && (pathname === "/auth" || pathname.startsWith("/auth/"));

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
  matcher: ["/", "/app/:path*", "/onboarding/:path*", "/auth/:path*"],
};
