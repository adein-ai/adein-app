import { resolveAuthRedirectOrigin } from "@/lib/auth-origin";
import { rateLimitSharedStrict } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { NextResponse } from "next/server";

const WINDOW_MS = 15 * 60 * 1000;
const GENERIC_SUCCESS = {
  ok: true,
  message: "If an account exists for that email, we sent a password reset link.",
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string };
    const email = String(body.email ?? "").trim();
    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    if (process.env.NODE_ENV === "production") {
      const ip = getClientIp(request);
      if (
        !(await rateLimitSharedStrict(`forgot:ip:${ip}`, 5, WINDOW_MS)) ||
        !(await rateLimitSharedStrict(`forgot:email:${email.toLowerCase()}`, 3, WINDOW_MS))
      ) {
        return NextResponse.json(
          { error: "Too many password reset requests. Please try again shortly." },
          { status: 429 }
        );
      }
    }

    const supabase = await createSupabaseServerClient();
    const origin = resolveAuthRedirectOrigin(request);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/callback?next=/auth/reset-password`,
    });

    if (error) {
      if (error.status === 429 || error.code === "over_email_send_rate_limit") {
        return NextResponse.json(
          { error: "Too many reset emails sent. Please wait a few minutes and try again." },
          { status: 429 }
        );
      }
      return NextResponse.json(GENERIC_SUCCESS);
    }

    return NextResponse.json(GENERIC_SUCCESS);
  } catch {
    return NextResponse.json(
      { error: "Could not send password reset email" },
      { status: 500 }
    );
  }
}
