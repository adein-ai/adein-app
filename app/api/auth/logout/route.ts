import { clearSessionCookies } from "@/lib/auth-session";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { NextResponse } from "next/server";

export async function POST() {
  const response = NextResponse.json({ ok: true });

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return response;
  } catch {
    clearSessionCookies(response);
    return response;
  }
}
