import { inferBrandFromInput } from "@/lib/brand";
import { LlmRequestError } from "@/lib/llm/errors";
import { executeScan } from "@/lib/scan";
import { getClientIp } from "@/lib/request-ip";
import { logSearchRequest } from "@/lib/search-log";
import { rateLimitSharedStrict, rateLimitResponseInit } from "@/lib/rate-limit";
import type { ScanRequestBody } from "@/lib/types";
import { NextResponse } from "next/server";

// Vercel Hobby caps serverless functions at 60s and fails the build above it.
// Raise this back to 300 on Pro.
export const maxDuration = 60;

// Public endpoint that fans out paid LLM calls — keep inputs small and throttled.
const MAX_FIELD_LENGTH = 200;
const SCAN_RATE_LIMIT = 5;
const SCAN_RATE_WINDOW_MS = 60 * 60 * 1000;
const GLOBAL_DAILY_LIMIT = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return NextResponse.json({ error: "Unsupported Media Type" }, { status: 415 });
    }
    const ip = getClientIp(request);
    if (!(await rateLimitSharedStrict(`scan:ip:${ip}`, SCAN_RATE_LIMIT, SCAN_RATE_WINDOW_MS)) ||
        !(await rateLimitSharedStrict("scan:global", GLOBAL_DAILY_LIMIT, DAY_MS))) {
      return NextResponse.json(
        { error: "Too many scans from this address. Please try again later." },
        rateLimitResponseInit()
      );
    }

    const body = (await request.json()) as ScanRequestBody;
    const brandInput = body.brandInput?.trim() ?? "";
    const category = body.category?.trim() ?? "";
    const brandName =
      body.brandName?.trim() || inferBrandFromInput(brandInput);

    if (
      brandInput.length > MAX_FIELD_LENGTH ||
      category.length > MAX_FIELD_LENGTH ||
      brandName.length > MAX_FIELD_LENGTH
    ) {
      return NextResponse.json(
        { error: "Inputs must be 200 characters or fewer" },
        { status: 400 }
      );
    }

    if (brandInput && category && brandName) {
      await logSearchRequest({
        ip: getClientIp(request),
        brandInput,
        brandName,
        category,
      });
    }

    const result = await executeScan(body);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof LlmRequestError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }

    const message =
      err instanceof Error ? err.message : "Scan failed";
    let status = 400;
    if (message.includes("API key")) {
      status = message.includes("not configured") ? 503 : 401;
    }
    // Known validation messages pass through; anything else stays generic so
    // internal details never reach the client.
    const clientMessage =
      status === 400 && !message.includes("required") && !message.includes("brand name")
        ? "Scan failed"
        : status === 503
          ? "Scan service is not configured"
          : status === 401
            ? "Scan service authorization failed"
            : message;
    if (clientMessage !== message) {
      console.error(JSON.stringify({ event: "scan_error", message }));
    }
    return NextResponse.json({ error: clientMessage }, { status });
  }
}
