import { applySessionToResponse, passwordGrantSignIn } from "@/lib/auth-session";
import { rateLimitSharedStrict } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { NextResponse } from "next/server";

const WINDOW_MS = 15 * 60 * 1000;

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

    const ip = getClientIp(request);
    if (
      !(await rateLimitSharedStrict(`login:ip:${ip}`, 20, WINDOW_MS)) ||
      !(await rateLimitSharedStrict(`login:email:${email.toLowerCase()}`, 10, WINDOW_MS))
    ) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429 }
      );
    }

    const session = await passwordGrantSignIn(email, password);
    const response = NextResponse.json({ ok: true });
    applySessionToResponse(response, session);
    return response;
  } catch {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }
}
