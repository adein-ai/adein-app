import { rateLimit, rateLimitResponseInit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

/**
 * Demo requests and newsletter signups from the marketing site.
 *
 * Both land in the existing `waitlist_emails` table, distinguished by `source`
 * and with the extra fields carried in `metadata`. Reusing that table avoids a
 * migration and means nothing is dropped on the floor while no transactional
 * email path exists in the repo — these are captured now and can be exported to
 * whichever email tool gets picked later.
 */

interface DemoRequestBody {
  email?: unknown;
  name?: unknown;
  company?: unknown;
  website?: unknown;
  goal?: unknown;
  source?: unknown;
}

const EMAIL_REGEX = /^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$/i;
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const MAX_FIELD = 2000;

const ALLOWED_SOURCES = new Set(["demo_request", "citation_brief", "first_scan"]);

/** Trim, cap length, and reject anything that isn't a string. */
function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, MAX_FIELD);
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!rateLimit(`demo:ip:${ip}`, RATE_LIMIT, RATE_WINDOW_MS)) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        rateLimitResponseInit(),
      );
    }

    // Reject oversized payloads before parsing — the five fields cap at 2000
    // chars each, so anything past 32KB is not a legitimate submission.
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (contentLength > 32_768) {
      return NextResponse.json({ error: "Request too large" }, { status: 413 });
    }

    const body = (await request.json()) as DemoRequestBody;
    const email = text(body.email);

    if (!email || !EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid work email address" },
        { status: 400 },
      );
    }

    const requestedSource = text(body.source) ?? "demo_request";
    const source = ALLOWED_SOURCES.has(requestedSource)
      ? requestedSource
      : "demo_request";

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { error: "This form isn't connected yet — email us instead." },
        { status: 503 },
      );
    }

    const { error } = await supabase.from("waitlist_emails").insert({
      email,
      source,
      metadata: {
        name: text(body.name),
        company: text(body.company),
        website: text(body.website),
        goal: text(body.goal),
        ip,
        user_agent: request.headers.get("user-agent"),
      },
    });

    if (error) {
      // Unique violation — the email already exists (e.g. from the waitlist).
      // Don't silently drop the new details: merge them onto the existing row
      // so a scan or demo request from a waitlist subscriber still reaches us.
      if (error.code === "23505") {
        const { error: updateError } = await supabase
          .from("waitlist_emails")
          .update({
            source,
            metadata: {
              name: text(body.name),
              company: text(body.company),
              website: text(body.website),
              goal: text(body.goal),
              ip,
              user_agent: request.headers.get("user-agent"),
            },
          })
          .eq("email", email);

        if (updateError) {
          console.error(
            JSON.stringify({
              event: "demo_request_update_error",
              message: updateError.message,
              code: updateError.code,
              source,
            }),
          );
        }
        return NextResponse.json({ ok: true, alreadySubmitted: true });
      }

      console.error(
        JSON.stringify({
          event: "demo_request_insert_error",
          message: error.message,
          code: error.code,
          source,
        }),
      );

      return NextResponse.json(
        { error: "Could not save that just now. Please try again." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
