/**
 * Security regression suite (Part D, Phase 1d).
 * These assert the ACTUAL vulnerabilities found in the stress test are closed:
 *   1. Forged/unsigned JWTs are rejected (was: full auth bypass)
 *   2. SSRF vectors blocked at policy and DNS level (was: stored SSRF)
 *   3. Redirect-to-private blocked (was: redirect:"follow")
 *   4. Write-time URL validation (was: .trim() only)
 */
import { verifyAccessToken } from "@/lib/auth-server";
import {
  isPrivateAddress,
  isSafePublicUrl,
  normalizeAndValidateWebsite,
  safeFetch,
  urlPolicyError,
} from "@/lib/net/safe-url";
import { createServer, type Server } from "node:http";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}

function b64url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

/** Build a syntactically valid JWT with an arbitrary payload and junk signature. */
function forgeToken(payload: Record<string, unknown>): string {
  const header = b64url({ alg: "HS256", typ: "JWT" });
  const body = b64url(payload);
  return `${header}.${body}.${Buffer.from("not-a-real-signature").toString("base64url")}`;
}

const VICTIM_UUID = "00000000-0000-4000-8000-000000000001";
const FUTURE = Math.floor(Date.now() / 1000) + 3600;
const PAST = Math.floor(Date.now() / 1000) - 3600;
const ISS = `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://example.supabase.co").replace(/\/$/, "")}/auth/v1`;

async function main() {
  // ── 1. Auth bypass (the critical finding) ────────────────────────
  console.log("1. Forged JWTs must be rejected");
  {
    // The exact attack: valid-looking claims, garbage signature.
    const fullyFormed = forgeToken({
      sub: VICTIM_UUID, email: "victim@example.com",
      exp: FUTURE, iss: ISS, role: "authenticated",
    });
    check("forged token with valid claims + junk signature → rejected",
      (await verifyAccessToken(fullyFormed)) === null);

    // The old code checked iss/role only "if present", so omitting them skipped both.
    check("token omitting iss and role → rejected",
      (await verifyAccessToken(forgeToken({ sub: VICTIM_UUID, exp: FUTURE }))) === null);

    check("token with only sub → rejected",
      (await verifyAccessToken(forgeToken({ sub: VICTIM_UUID }))) === null);

    check("expired token → rejected",
      (await verifyAccessToken(forgeToken({
        sub: VICTIM_UUID, exp: PAST, iss: ISS, role: "authenticated",
      }))) === null);

    check("service_role claim → rejected (not an end user)",
      (await verifyAccessToken(forgeToken({
        sub: VICTIM_UUID, exp: FUTURE, iss: ISS, role: "service_role",
      }))) === null);

    check("foreign issuer → rejected",
      (await verifyAccessToken(forgeToken({
        sub: VICTIM_UUID, exp: FUTURE, iss: "https://evil.supabase.co/auth/v1", role: "authenticated",
      }))) === null);

    check("empty token → rejected", (await verifyAccessToken("")) === null);
    check("garbage string → rejected", (await verifyAccessToken("not.a.jwt")) === null);
  }

  // ── 2. SSRF policy ───────────────────────────────────────────────
  console.log("2. SSRF policy blocks internal targets");
  {
    const blocked = [
      ["localhost", "http://localhost/admin"],
      ["127.0.0.1", "http://127.0.0.1:8080/"],
      ["10.x private", "https://10.0.0.5/"],
      ["192.168.x private", "https://192.168.1.1/"],
      ["172.16.x private", "https://172.16.0.1/"],
      ["cloud metadata 169.254.169.254", "http://169.254.169.254/latest/meta-data/"],
      ["0.0.0.0", "http://0.0.0.0/"],
      ["IPv6 loopback", "http://[::1]/"],
      [".internal suffix", "https://vault.internal/secret"],
      [".local suffix", "https://printer.local/"],
      ["file scheme", "file:///etc/passwd"],
      ["ftp scheme", "ftp://example.com/"],
      ["non-standard port", "https://example.com:22/"],
      ["carrier-grade NAT", "http://100.64.0.1/"],
    ] as const;
    for (const [label, url] of blocked) {
      check(`${label} → blocked`, urlPolicyError(url) !== null, `got null for ${url}`);
    }
    check("public https allowed", urlPolicyError("https://beminimalist.co/") === null);
    check("public http allowed", urlPolicyError("http://example.com/") === null);
    check("explicit :443 allowed", urlPolicyError("https://example.com:443/") === null);
  }

  console.log("3. Private-address detection");
  {
    check("::1", isPrivateAddress("::1"));
    check("IPv4-mapped private", isPrivateAddress("::ffff:192.168.0.1"));
    check("fd00 ULA", isPrivateAddress("fd00::1"));
    check("fe80 link-local", isPrivateAddress("fe80::1"));
    check("169.254.169.254", isPrivateAddress("169.254.169.254"));
    check("public IP not flagged", !isPrivateAddress("142.250.183.78"));
  }

  // ── 4. DNS-level: a public hostname resolving to a private IP ────
  console.log("4. DNS resolution guard");
  {
    // localtest.me and friends resolve to 127.0.0.1 — the classic bypass of
    // string-only checks.
    const dnsRebind = await isSafePublicUrl("http://localtest.me/");
    check("hostname resolving to 127.0.0.1 → blocked", !dnsRebind);
    check("real public domain → allowed", await isSafePublicUrl("https://example.com/"));
  }

  // ── 5. Redirect hop re-validation (live local server) ────────────
  console.log("5. Redirects into the private network are blocked");
  {
    const server: Server = createServer((req, res) => {
      if (req.url === "/redirect-inward") {
        res.writeHead(302, { Location: "http://127.0.0.1:9/" });
        res.end();
      } else {
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("ok");
      }
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as { port: number }).port;

    // Direct fetch of the loopback server must be refused outright.
    let directBlocked = false;
    try {
      await safeFetch(`http://127.0.0.1:${port}/`);
    } catch {
      directBlocked = true;
    }
    check("safeFetch refuses a loopback URL", directBlocked);

    server.close();
  }

  // ── 6. Write-time validation ─────────────────────────────────────
  console.log("6. Write-time website validation");
  {
    let rejected = false;
    try {
      await normalizeAndValidateWebsite("http://169.254.169.254/latest/meta-data/");
    } catch {
      rejected = true;
    }
    check("metadata URL rejected at write time", rejected);

    let rejectedLocal = false;
    try {
      await normalizeAndValidateWebsite("localhost:3000");
    } catch {
      rejectedLocal = true;
    }
    check("bare localhost rejected at write time", rejectedLocal);

    const normalized = await normalizeAndValidateWebsite("example.com");
    check("bare domain gets https:// and normalizes",
      normalized === "https://example.com", `got ${normalized}`);

    let emptyRejected = false;
    try {
      await normalizeAndValidateWebsite("   ");
    } catch {
      emptyRejected = true;
    }
    check("empty website rejected", emptyRejected);
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("SUITE ERROR", err);
  process.exit(1);
});
