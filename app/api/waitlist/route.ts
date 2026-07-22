import { rateLimit, rateLimitResponseInit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

interface WaitlistRequestBody {
  email?: unknown;
}

const EMAIL_REGEX = /^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$/i;
const WAITLIST_RATE_LIMIT = 10;
const WAITLIST_RATE_WINDOW_MS = 60 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!rateLimit(`waitlist:ip:${ip}`, WAITLIST_RATE_LIMIT, WAITLIST_RATE_WINDOW_MS)) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        rateLimitResponseInit()
      );
    }

    const body = (await request.json()) as WaitlistRequestBody;
    const email = typeof body.email === "string" ? body.email.trim() : "";

    if (!email || !EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { error: "Waitlist service is not configured" },
        { status: 503 }
      );
    }

    const { error } = await supabase.from("waitlist_emails").insert({
      email,
      source: "landing_page",
      metadata: {
        ip: getClientIp(request),
        user_agent: request.headers.get("user-agent"),
      },
    });

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ ok: true, alreadyJoined: true });
      }

      console.error(
        JSON.stringify({
          event: "waitlist_insert_supabase_error",
          message: error.message,
          code: error.code,
        })
      );

      return NextResponse.json(
        { error: "Unable to join waitlist right now" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, alreadyJoined: false });
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload" },
      { status: 400 }
    );
  }
}
