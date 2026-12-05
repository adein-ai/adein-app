import { resolveAuthRedirectOrigin } from "@/lib/auth-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { rateLimitSharedStrict } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { NextResponse } from "next/server";

const GENERIC_SUCCESS = {
  ok: true,
  verificationRequired: true,
  message: "Check your email to verify your account before signing in.",
};

function formatSignupError(err: {
  code?: string;
  status?: number;
  message?: string;
}): { error: string; status: number } {
  const code = err.code ?? "";
  const rawMessage = err.message?.trim() ?? "";

  if (err.status === 0 || /fetch failed|enotfound|econnrefused|etimedout/i.test(rawMessage)) {
    return {
      error: "Unable to reach the authentication service. Check your network or Supabase URL configuration.",
      status: 503,
    };
  }
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || err.status === 429) {
    return {
      error: "Too many verification emails sent. Please wait a few minutes and try again.",
      status: 429,
    };
  }
  if (code === "email_address_invalid" || /unable to validate email|invalid email/i.test(rawMessage)) {
    return { error: "Please enter a valid email address.", status: 400 };
  }
  if (code === "weak_password" || /password.*weak|password.*short/i.test(rawMessage)) {
    return {
      error: "Password is too weak. Use at least 8 characters with letters and numbers.",
      status: 400,
    };
  }
  if (code === "signup_disabled" || code === "email_provider_disabled") {
    return { error: "New signups are currently disabled.", status: 403 };
  }
  if (/error sending confirmation|smtp|mail/i.test(rawMessage)) {
    return {
      error: `Signup could not be completed: ${rawMessage}`,
      status: 502,
    };
  }
  if (rawMessage) {
    return {
      error: `Signup could not be completed: ${rawMessage}`,
      status: err.status && err.status >= 400 && err.status < 600 ? err.status : 400,
    };
  }
  return { error: "Signup could not be completed", status: 400 };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string; password?: string };
    const email = String(body.email ?? "").trim();
    const password = String(body.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 }
      );
    }

    if (process.env.NODE_ENV === "production") {
      const ip = getClientIp(request);
      if (!(await rateLimitSharedStrict(`signup:ip:${ip}`, 5, 15 * 60 * 1000))) {
        return NextResponse.json(
          { error: "Too many signup attempts from this network. Please try again in 15 minutes." },
          { status: 429 }
        );
      }
    }

    const supabase = await createSupabaseServerClient();
    const origin = resolveAuthRedirectOrigin(request);
    const { error: createError } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${origin}/auth/callback` },
    });

    if (createError) {
      // Do not reveal whether an email already has an account.
      if (createError.status === 422 || createError.code === "user_already_exists") {
        return NextResponse.json(GENERIC_SUCCESS);
      }
      console.error(
        JSON.stringify({
          event: "signup_error",
          code: createError.code,
          status: createError.status,
          message: createError.message,
        })
      );
      const formatted = formatSignupError(createError);
      return NextResponse.json({ error: formatted.error }, { status: formatted.status });
    }

    return NextResponse.json(GENERIC_SUCCESS);
  } catch (err) {
    const reason = err instanceof Error ? err.message.trim() : "";
    console.error(
      JSON.stringify({
        event: "signup_error",
        message: reason || String(err),
      })
    );
    return NextResponse.json(
      {
        error: reason
          ? `Signup could not be completed: ${reason}`
          : "Signup could not be completed",
      },
      { status: 400 }
    );
  }
}
