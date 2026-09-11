import { NextResponse } from "next/server";
import { performAdminAction, parseAction } from "@/lib/admin/actions";
import { currentOperator } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/* Dry-run command center writes. Operator allowlist only; everyone else sees the same 404 the
   page gives, so the route's existence is not confirmed to a customer. */
export async function POST(request: Request) {
  const operator = await currentOperator(request);
  if (!operator) return new NextResponse(null, { status: 404 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "Service not configured" }, { status: 503 });
  const action = parseAction(await request.json().catch(() => null));
  if (!action) return NextResponse.json({ ok: false, message: "Bad request" }, { status: 400 });
  try {
    const result = await performAdminAction(supabase, operator.id, action);
    return NextResponse.json(result, { status: result.ok ? 200 : 409 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Action failed";
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
