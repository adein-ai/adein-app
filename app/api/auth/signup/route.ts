import {
  applySessionToResponse,
  passwordGrantSignIn,
} from "@/lib/auth-session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import type { AuthError } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

function isDuplicateUserError(error: AuthError): boolean {
  const message = error.message.toLowerCase();
  return (
    error.status === 422 ||
    error.code === "email_exists" ||
    message.includes("already") ||
    message.includes("registered")
  );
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

    const ip = getClientIp(request);
    if (!rateLimit(`signup:ip:${ip}`, 5, 15 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429 }
      );
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase auth is not configured" },
        { status: 500 }
      );
    }

    const { error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (createError) {
      if (isDuplicateUserError(createError)) {
        return NextResponse.json(
          {
            error:
              "An account with this email already exists. Log in instead, or use a different email.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: createError.message }, { status: 400 });
    }

    const session = await passwordGrantSignIn(email, password);
    const response = NextResponse.json({ ok: true });
    applySessionToResponse(response, session);
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Signup failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
