import { clearSessionCookies } from "@/lib/auth-session";
import { createSupabaseServerClient } from "@/lib/supabase/server-auth";
import { NextResponse } from "next/server";

export async function POST() {
  const response = NextResponse.json({ ok: true });

  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    // Best-effort server revoke; always clear local session cookies below.
  }

  clearSessionCookies(response);
  return response;
}
