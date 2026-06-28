import {
  applySessionToResponse,
  passwordGrantSignIn,
} from "@/lib/auth-session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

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

    if (createError && !createError.message.toLowerCase().includes("already")) {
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
