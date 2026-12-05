"use client";

import { OrbitMark } from "@/app/components/OrbitMark";
import { apiFetch } from "@/lib/auth-client";
import { useState, type FormEvent } from "react";
import styles from "../styles.module.css";

const MIN_PASSWORD = 8;

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Could not update your password.");
        setLoading(false);
        return;
      }

      setDone(true);
      const meRes = await apiFetch("/api/workspace/me");
      if (meRes.ok) {
        const me = (await meRes.json().catch(() => ({}))) as {
          onboardingCompleted?: boolean;
        };
        window.location.assign(me.onboardingCompleted ? "/app" : "/onboarding");
        return;
      }
      window.location.assign("/onboarding");
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
      setLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.singleShell}>
        <div className={styles.brandBar}>
          <span className={styles.brandMarkRing}>
            <OrbitMark size={30} durationSeconds={9} />
          </span>
          <span className={styles.wordmark}>Adein</span>
        </div>

        <header className={styles.header}>
          <h1>Set a new password</h1>
          <p>Choose a strong password for your Adein account.</p>
        </header>

        <form className={styles.form} onSubmit={submit}>
          <div className={styles.field}>
            <label htmlFor="reset-password">New password</label>
            <div className={styles.passwordWrap}>
              <input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                minLength={MIN_PASSWORD}
                required
                disabled={loading || done}
              />
              <button
                type="button"
                className={styles.reveal}
                onClick={() => setShowPassword((v) => !v)}
                aria-pressed={showPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
                disabled={loading || done}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="reset-confirm">Confirm password</label>
            <input
              id="reset-confirm"
              type={showPassword ? "text" : "password"}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              placeholder="Repeat your new password"
              minLength={MIN_PASSWORD}
              required
              disabled={loading || done}
            />
          </div>

          <button
            type="submit"
            className={styles.primary}
            disabled={loading || done}
          >
            {loading ? "Saving…" : done ? "Redirecting…" : "Update password"}
          </button>
        </form>

        {error ? (
          <p className={`${styles.error} ${styles.feedbackBelow}`} role="alert">
            <span>{error}</span>
          </p>
        ) : null}

        <p className={styles.switchNote}>
          <a href="/auth" className={styles.switchBtn}>
            Back to log in
          </a>
        </p>
      </div>
    </main>
  );
}
