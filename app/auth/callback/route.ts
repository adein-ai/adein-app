import { resolveAuthRedirectOrigin } from "@/lib/auth-origin";
import { applySessionToResponse } from "@/lib/auth-session";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = resolveAuthRedirectOrigin(request);
  const code = url.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL("/auth?error=invalid_verification_link", origin));
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.session) throw error ?? new Error("Missing session");

    const response = NextResponse.redirect(new URL("/onboarding", origin));
    applySessionToResponse(response, {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      expires_at: data.session.expires_at,
      token_type: data.session.token_type,
      user: data.session.user,
    });
    return response;
  } catch {
    return NextResponse.redirect(new URL("/auth?error=verification_failed", origin));
  }
}
