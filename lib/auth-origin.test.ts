import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  resolveAuthRedirectOrigin,
  resolveAppOriginFromEnv,
  isLocalOrigin,
} from "./auth-origin";

const ORIGINAL_ENV = {
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  VERCEL_URL: process.env.VERCEL_URL,
};

function setEnv(key: keyof typeof ORIGINAL_ENV, value: string | undefined) {
  if (value === undefined) {
    delete (process.env as Record<string, string | undefined>)[key];
  } else {
    (process.env as Record<string, string | undefined>)[key] = value;
  }
}

afterEach(() => {
  setEnv("NODE_ENV", ORIGINAL_ENV.NODE_ENV);
  setEnv("NEXT_PUBLIC_APP_URL", ORIGINAL_ENV.NEXT_PUBLIC_APP_URL);
  setEnv("VERCEL_PROJECT_PRODUCTION_URL", ORIGINAL_ENV.VERCEL_PROJECT_PRODUCTION_URL);
  setEnv("VERCEL_URL", ORIGINAL_ENV.VERCEL_URL);
});

describe("isLocalOrigin", () => {
  it("recognizes localhost and loopback origins", () => {
    assert.equal(isLocalOrigin("http://localhost:3000"), true);
    assert.equal(isLocalOrigin("http://127.0.0.1:3001"), true);
    assert.equal(isLocalOrigin("https://app.adein.ai"), false);
  });
});

describe("resolveAuthRedirectOrigin", () => {
  it("follows NEXT_PUBLIC_APP_URL from env in local dev", () => {
    setEnv("NODE_ENV", "development");
    setEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");

    const req = new Request("http://localhost:3001/api/auth/signup", {
      headers: { host: "localhost:3001" },
    });
    assert.equal(resolveAuthRedirectOrigin(req), "http://localhost:3000");
  });

  it("falls back to request origin in local dev when NEXT_PUBLIC_APP_URL is unset", () => {
    setEnv("NODE_ENV", "development");
    setEnv("NEXT_PUBLIC_APP_URL", undefined);

    const req = new Request("http://localhost:3001/api/auth/signup", {
      headers: { host: "localhost:3001" },
    });
    assert.equal(resolveAuthRedirectOrigin(req), "http://localhost:3001");
  });

  it("uses NEXT_PUBLIC_APP_URL in production when it is a live origin", () => {
    setEnv("NODE_ENV", "production");
    setEnv("NEXT_PUBLIC_APP_URL", "https://app.adein.ai/");

    const req = new Request("https://preview-123.vercel.app/api/auth/signup", {
      headers: { host: "preview-123.vercel.app" },
    });
    assert.equal(resolveAuthRedirectOrigin(req), "https://app.adein.ai");
  });

  it("ignores localhost NEXT_PUBLIC_APP_URL in production and falls back to live origin", () => {
    setEnv("NODE_ENV", "production");
    setEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", "app.adein.ai");

    const req = new Request("http://localhost:3000/api/auth/signup");
    assert.equal(resolveAuthRedirectOrigin(req), "https://app.adein.ai");
  });

  it("uses x-forwarded-host and x-forwarded-proto in production when env URLs are absent", () => {
    setEnv("NODE_ENV", "production");
    setEnv("NEXT_PUBLIC_APP_URL", undefined);
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", undefined);
    setEnv("VERCEL_URL", undefined);

    const req = new Request("http://internal:3000/api/auth/signup", {
      headers: {
        "x-forwarded-host": "app.adein.ai",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(resolveAuthRedirectOrigin(req), "https://app.adein.ai");
  });
});

describe("resolveAppOriginFromEnv", () => {
  it("reads NEXT_PUBLIC_APP_URL without hardcoded fallback", () => {
    setEnv("NODE_ENV", "development");
    setEnv("NEXT_PUBLIC_APP_URL", undefined);
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", undefined);
    setEnv("VERCEL_URL", undefined);
    assert.equal(resolveAppOriginFromEnv(), null);

    setEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000/");
    assert.equal(resolveAppOriginFromEnv(), "http://localhost:3000");
  });
});
