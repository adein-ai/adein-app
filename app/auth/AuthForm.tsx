"use client";

import { apiFetch } from "@/lib/auth-client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import styles from "./styles.module.css";

type Mode = "login" | "signup";

// Only allow same-origin relative paths as post-auth redirect targets
// ("/path" but not "//host" or "/\host") to prevent open redirects.
function safeNextPath(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  return /^\/(?![/\\])/.test(value) ? value : null;
}

export default function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>(() =>
    searchParams.get("mode") === "signup" ? "signup" : "login"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await apiFetch("/api/workspace/me");
        if (!mounted || !res.ok) return;
        const next = safeNextPath(searchParams.get("next")) ?? "/app";
        router.replace(next);
      } catch {
        // no-op
      }
    })();
    return () => {
      mounted = false;
    };
  }, [router, searchParams]);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (!email.trim() || !password) {
        throw new Error("Email and password are required");
      }

      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const res = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Authentication failed");
      }

      const nextParam = safeNextPath(searchParams.get("next"));
      if (nextParam) {
        window.location.assign(nextParam);
        return;
      }

      const meRes = await apiFetch("/api/workspace/me");
      if (meRes.ok) {
        const me = (await meRes.json()) as { onboardingCompleted?: boolean };
        window.location.assign(me.onboardingCompleted ? "/app" : "/onboarding");
        return;
      }

      window.location.assign(mode === "signup" ? "/onboarding" : "/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <form className={styles.card} onSubmit={submit}>
        <h1>{mode === "login" ? "Log in" : "Create account"}</h1>
        <p>
          {mode === "login"
            ? "Access your CleraEO workspace"
            : "Create your CleraEO workspace account"}
        </p>

        <label className={styles.field}>
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>
        <label className={styles.field}>
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </label>

        {error ? <p className={styles.error}>{error}</p> : null}

        <button type="submit" className={styles.primary} disabled={loading}>
          {loading ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}
        </button>

        <button
          type="button"
          className={styles.link}
          onClick={() => {
            setMode((m) => (m === "login" ? "signup" : "login"));
            setError(null);
          }}
          disabled={loading}
        >
          {mode === "login" ? "Need an account? Sign up" : "Already have an account? Log in"}
        </button>
      </form>
    </main>
  );
}
