import { inferBrandFromInput } from "@/lib/brand";
import { LlmRequestError } from "@/lib/llm/errors";
import { executeScan } from "@/lib/scan";
import { getClientIp } from "@/lib/request-ip";
import { logSearchRequest } from "@/lib/search-log";
import type { ScanRequestBody } from "@/lib/types";
import { NextResponse } from "next/server";

export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ScanRequestBody;
    const brandInput = body.brandInput?.trim() ?? "";
    const category = body.category?.trim() ?? "";
    const brandName =
      body.brandName?.trim() || inferBrandFromInput(brandInput);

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
    return NextResponse.json({ error: message }, { status });
  }
}
