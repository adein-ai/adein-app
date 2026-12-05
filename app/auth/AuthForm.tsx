"use client";

import { OrbitMark } from "@/app/components/OrbitMark";
import { apiFetch } from "@/lib/auth-client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import styles from "./styles.module.css";

type Mode = "login" | "signup" | "forgot";

/** Signup rejects anything shorter server-side (app/api/auth/signup). */
const MIN_PASSWORD = 8;

// Only allow same-origin relative paths as post-auth redirect targets
// ("/path" but not "//host" or "/\host") to prevent open redirects.
function safeNextPath(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  return /^\/(?![/\\])/.test(value) ? value : null;
}

/* The two routes answer with distinct statuses, so the copy can say what
   actually happened instead of echoing "Authentication failed". 429 gets no
   countdown on purpose: the limiter sends no Retry-After (lib/rate-limit.ts),
   so any timer would be a number we invented. */
function messageForStatus(
  status: number,
  mode: Mode,
  serverError?: string
): string {
  if (status === 429) {
    return serverError ?? "Too many attempts. Please try again shortly.";
  }
  if (status === 401) {
    return "That email and password don't match an account.";
  }
  if (status === 409) {
    return serverError ?? "An account with this email already exists.";
  }
  if (status >= 500) {
    return "We couldn't reach the sign-in service. Please try again in a moment.";
  }
  return (
    serverError ??
    (mode === "login" ? "We couldn't log you in." : "We couldn't create your account.")
  );
}

/* Proof points, not promises: each one is something the product does today.
   Only ChatGPT and Claude are wired, so neither the copy nor the footnote
   implies a wider engine sweep. */
const VALUE_POINTS = [
  {
    title: "Your first scan is free",
    body: "Set up your brand and run a full scan before you decide anything.",
  },
  {
    title: "Answer-engine visibility",
    body: "See how often assistants name your brand on the questions your buyers actually ask.",
  },
  {
    title: "Position, not just presence",
    body: "Where you land in the answer, who gets named beside you, and which sources they cite.",
  },
];

/* Supplied by the server component in page.tsx from the live engine-availability map, never
   hardcoded here: this panel is read by people who have not signed up yet, so a stale claim is a
   promise we are not keeping. An empty list renders nothing rather than an empty sentence. */
export default function AuthForm({ engines = [] }: { engines?: string[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>(() =>
    searchParams.get("mode") === "signup" ? "signup" : "login"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  // Held until the session probe answers, so an already-signed-in visitor
  // never sees the form flash before the redirect lands.
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [canResend, setCanResend] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    const modeParam = searchParams.get("mode");
    if (modeParam === "signup" || modeParam === "login") {
      setMode(modeParam);
    }
  }, [searchParams]);

  // Surface errors relayed through query params by /auth/callback (e.g.
  // ?error=verification_failed or ?error=invalid_verification_link).
  useEffect(() => {
    const urlError = searchParams.get("error");
    if (!urlError) return;
    const messages: Record<string, string> = {
      verification_failed:
        "Email verification failed. The link may have expired — try signing up again.",
      invalid_verification_link:
        "The verification link is invalid or was already used. Please sign up again.",
    };
    setError(messages[urlError] ?? "Something went wrong. Please try again.");
    if (urlError === "verification_failed" || urlError === "invalid_verification_link") {
      setCanResend(true);
    }
  }, [searchParams]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await apiFetch("/api/workspace/me");
        if (!mounted) return;
        if (res.ok) {
          const me = (await res.json().catch(() => ({}))) as {
            onboardingCompleted?: boolean;
          };
          const fallback = me.onboardingCompleted ? "/app" : "/onboarding";
          const next = safeNextPath(searchParams.get("next")) ?? fallback;
          router.replace(next);
          return; // stay on the gate, the redirect is already in flight
        }
      } catch {
        // probe failed, fall through and let them sign in by hand
      }
      if (mounted) setChecking(false);
    })();
    return () => {
      mounted = false;
    };
  }, [router, searchParams]);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
    setCanResend(false);
  }

  async function handleResend() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Enter your work email above, then click Resend verification email.");
      return;
    }
    setResending(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        setError(payload.error ?? "Could not resend verification email.");
      } else {
        setNotice(
          payload.message ??
            "If an unverified account exists for that email, we sent a fresh verification link."
        );
      }
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setResending(false);
    }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    setError(null);
    setNotice(null);
    setCanResend(false);

    if (mode === "forgot") {
      if (!email.trim()) {
        setError("Enter your work email to receive a reset link.");
        return;
      }
      setLoading(true);
      try {
        const res = await apiFetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim() }),
        });
        const payload = (await res.json().catch(() => ({}))) as {
          error?: string;
          message?: string;
        };
        if (!res.ok) {
          setError(payload.error ?? "Could not send password reset email.");
        } else {
          setNotice(
            payload.message ??
              "If an account exists for that email, we sent a password reset link."
          );
        }
      } catch {
        setError("We couldn't reach the server. Check your connection and try again.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setError("Email and password are required");
      return;
    }
    if (mode === "signup" && password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters`);
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const res = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      if (!res.ok) {
        // A gateway error can answer with HTML, so the body is best-effort.
        const payload = (await res
          .json()
          .catch(() => ({}))) as { error?: string };
        setError(messageForStatus(res.status, mode, payload.error));
        setLoading(false);
        return;
      }

      if (mode === "signup") {
        const payload = (await res.json().catch(() => ({}))) as { message?: string };
        setNotice(payload.message ?? "Check your email to verify your account before signing in.");
        setCanResend(true);
        setPassword("");
        setLoading(false);
        return;
      }

      const nextParam = safeNextPath(searchParams.get("next"));
      if (nextParam) {
        window.location.assign(nextParam);
        return;
      }

      try {
        const meRes = await apiFetch("/api/workspace/me");
        if (meRes.ok) {
          const me = (await meRes.json()) as { onboardingCompleted?: boolean };
          window.location.assign(me.onboardingCompleted ? "/app" : "/onboarding");
          return;
        }
      } catch {
        // Login already succeeded; fall through to /app rather than showing a login failure.
      }

      window.location.assign("/app");
    } catch {
      // Every HTTP status is handled above, so only a dropped connection or
      // an unparseable body lands here — don't surface "Failed to fetch".
      setError("We couldn't reach the server. Check your connection and try again.");
      setLoading(false);
    }
  }

  const isLogin = mode === "login";
  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";

  if (checking) {
    return (
      <main className={styles.page}>
        <div className={styles.shell}>
          <div className={styles.gate}>
            <span className={styles.gateMark}>
              <OrbitMark size={30} durationSeconds={1.6} />
            </span>
            <p>Checking your session…</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <aside className={styles.brandPanel}>
          <div className={styles.brandTop}>
            <div className={styles.brandBar}>
              <span className={styles.brandMarkRing}>
                <OrbitMark size={30} durationSeconds={9} />
              </span>
              <span className={styles.wordmark}>Adein</span>
            </div>

            <h2 className={styles.pitch}>
              Know how AI answers describe your brand.
            </h2>
            <p className={styles.pitchSub}>
              Buyers ask an assistant before they ask you. Adein tracks what
              comes back.
            </p>
          </div>

          <ul className={styles.valueList}>
            {VALUE_POINTS.map((point, idx) => (
              <li key={point.title} className={styles.valueItem}>
                <span className={styles.valueIndex} aria-hidden="true">
                  0{idx + 1}
                </span>
                <div>
                  <b>{point.title}</b>
                  <span>{point.body}</span>
                </div>
              </li>
            ))}
          </ul>

          {engines.length > 0 && (
            <div className={styles.engineNote}>
              <span className={styles.engineLabel}>Engines wired today</span>
              <div className={styles.enginePills}>
                {engines.map((name) => (
                  <span key={name} className={styles.enginePill}>
                    <span className={styles.engineDot} aria-hidden="true" />
                    {name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </aside>

        <section className={styles.formPanel}>
          <div
            className={styles.tabs}
            role="group"
            aria-label="Log in or create an account"
          >
            <button
              type="button"
              className={
                isLogin ? `${styles.tab} ${styles.tabActive}` : styles.tab
              }
              aria-pressed={isLogin}
              onClick={() => switchMode("login")}
              disabled={loading}
            >
              Log in
            </button>
            <button
              type="button"
              className={
                isSignup ? `${styles.tab} ${styles.tabActive}` : styles.tab
              }
              aria-pressed={isSignup}
              onClick={() => switchMode("signup")}
              disabled={loading}
            >
              Create account
            </button>
          </div>

          <header className={styles.header}>
            <h1>
              {isForgot
                ? "Reset your password"
                : isLogin
                  ? "Welcome back"
                  : "Create your workspace"}
            </h1>
            <p>
              {isForgot
                ? "Enter your work email and we'll send a recovery link."
                : isLogin
                  ? "Log in to pick up where your last scan left off."
                  : "Two minutes to set up, and your first scan is on us."}
            </p>
          </header>

          <form className={styles.form} onSubmit={submit}>
            <div className={styles.field}>
              <label htmlFor="auth-email">Work email</label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@company.com"
                required
                disabled={loading}
              />
            </div>

            {isForgot ? null : (
              <div className={styles.field}>
                <div className={styles.labelRow}>
                  <label htmlFor="auth-password">Password</label>
                  {isLogin ? (
                    <button
                      type="button"
                      className={styles.forgotBtn}
                      onClick={() => switchMode("forgot")}
                      disabled={loading}
                    >
                      Forgot password?
                    </button>
                  ) : null}
                </div>
                {/* The wrapper is a div, not a label: it holds the reveal
                    button, and a button inside a label steals its click. */}
                <div className={styles.passwordWrap}>
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={isLogin ? "current-password" : "new-password"}
                    placeholder={isLogin ? "Your password" : "At least 8 characters"}
                    required
                    minLength={isLogin ? undefined : MIN_PASSWORD}
                    aria-describedby={isLogin ? undefined : "auth-password-hint"}
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className={styles.reveal}
                    onClick={() => setShowPassword((v) => !v)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    disabled={loading}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                {isLogin ? null : (
                  <p className={styles.hint} id="auth-password-hint">
                    Use at least {MIN_PASSWORD} characters.
                  </p>
                )}
              </div>
            )}

            <button type="submit" className={styles.primary} disabled={loading}>
              {loading
                ? "Please wait…"
                : isForgot
                  ? "Send reset link"
                  : isLogin
                    ? "Log in"
                    : "Create account"}
            </button>
          </form>

          <p className={styles.switchNote}>
            {isForgot
              ? "Remembered your password?"
              : isLogin
                ? "New to Adein?"
                : "Already have an account?"}
            <button
              type="button"
              className={styles.switchBtn}
              onClick={() => switchMode(isLogin ? "signup" : "login")}
              disabled={loading}
            >
              {isLogin ? "Create an account" : "Log in"}
            </button>
          </p>

          {error ? (
            <div className={`${styles.error} ${styles.feedbackBelow}`} role="alert">
              <span>{error}</span>
              {canResend ? (
                <button
                  type="button"
                  className={styles.errorAction}
                  onClick={() => void handleResend()}
                  disabled={resending || loading}
                >
                  {resending ? "Sending…" : "Resend verification email"}
                </button>
              ) : null}
            </div>
          ) : null}

          {notice ? (
            <div className={`${styles.notice} ${styles.feedbackBelow}`} role="status">
              <span>{notice}</span>
              {canResend && isSignup ? (
                <button
                  type="button"
                  className={styles.noticeAction}
                  onClick={() => void handleResend()}
                  disabled={resending || loading}
                >
                  {resending ? "Sending…" : "Resend verification email"}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
