import { getRequestUser } from "@/lib/auth-server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { NextResponse } from "next/server";

const MIN_PASSWORD = 8;

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json(
        { error: "Your reset link has expired. Request a new password reset link." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as { password?: string };
    const password = String(body.password ?? "");
    if (password.length < MIN_PASSWORD) {
      return NextResponse.json(
        { error: `Password must be at least ${MIN_PASSWORD} characters` },
        { status: 400 }
      );
    }

    try {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (!error) {
        return NextResponse.json({ ok: true });
      }
    } catch {
      // Fall through to verified admin update below.
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json(
        { error: "Authentication service is unavailable" },
        { status: 503 }
      );
    }
    const { error: adminError } = await admin.auth.admin.updateUserById(user.id, {
      password,
    });
    if (adminError) {
      return NextResponse.json(
        { error: adminError.message || "Could not update password" },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not update password" },
      { status: 500 }
    );
  }
}
