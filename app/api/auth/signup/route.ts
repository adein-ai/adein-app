import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { rateLimitSharedStrict } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { NextResponse } from "next/server";

const GENERIC_SUCCESS = {
  ok: true,
  verificationRequired: true,
  message: "Check your email to verify your account before signing in.",
};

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

    const ip = getClientIp(request);
    if (!(await rateLimitSharedStrict(`signup:ip:${ip}`, 5, 15 * 60 * 1000))) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429 }
      );
    }

    const supabase = await createSupabaseServerClient();
    const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL?.trim();
    const origin = configuredOrigin
      ? new URL(configuredOrigin).origin
      : new URL(request.url).origin;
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
      console.error(JSON.stringify({ event: "signup_error", code: createError.code }));
      return NextResponse.json({ error: "Signup could not be completed" }, { status: 400 });
    }

    return NextResponse.json(GENERIC_SUCCESS);
  } catch (err) {
    console.error(JSON.stringify({ event: "signup_error", message: err instanceof Error ? err.message : String(err) }));
    return NextResponse.json({ error: "Signup could not be completed" }, { status: 400 });
  }
}
