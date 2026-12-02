import { resolveAuthRedirectOrigin } from "@/lib/auth-origin";
import { applySessionToResponse } from "@/lib/auth-session";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "email",
  "recovery",
  "magiclink",
  "email_change",
]);

function safeNextPath(raw: string | null): string | null {
  const value = raw?.trim();
  if (!value) return null;
  return /^\/(?![/\\])/.test(value) ? value : null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = resolveAuthRedirectOrigin(request);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const rawType = url.searchParams.get("type");
  const nextPath = safeNextPath(url.searchParams.get("next"));

  if (!code && (!tokenHash || !rawType || !ALLOWED_OTP_TYPES.has(rawType as EmailOtpType))) {
    return NextResponse.redirect(new URL("/auth?error=invalid_verification_link", origin));
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({
          token_hash: tokenHash!,
          type: rawType as EmailOtpType,
        });

    if (error || !data.session) throw error ?? new Error("Missing session");

    const destination =
      nextPath ?? (rawType === "recovery" ? "/auth/reset-password" : "/onboarding");
    const response = NextResponse.redirect(new URL(destination, origin));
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
