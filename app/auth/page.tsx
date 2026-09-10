import { Suspense } from "react";
import { OrbitMark } from "@/app/components/OrbitMark";
import { ENGINE_IDS, ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { engineAvailability } from "@/lib/visibility/v3/kill-switch";
import AuthPage from "./AuthForm";
import styles from "./styles.module.css";

/* The engine list on the sign-in panel is a promise made to someone who has not signed up yet,
   so it has to be the truth rather than a string someone remembered to update. It was hardcoded
   as "ChatGPT and Claude" and was still saying that on 2026-09-10, long after Gemini and
   Perplexity were wired — read from the same availability map the admin panel uses instead.

   This is a server component, so the env-backed config is readable here and never reaches the
   browser. The value is resolved when the page renders, which on a static prerender means build
   time; that is the right cadence, because changing an engine's env var on Vercel needs a
   redeploy to take effect anyway. */
function wiredEngineLabels(): string[] {
  const availability = engineAvailability();
  return ENGINE_IDS.filter((engine) => availability[engine] === "available").map(
    (engine) => ENGINE_LABELS[engine]
  );
}

/* AuthForm reads useSearchParams (?next, ?mode), so it has to sit behind a
   Suspense boundary. The fallback is the same shell and orbit as the form's
   own session check — the page shouldn't flash an empty canvas first. */
function AuthFallback() {
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <div className={styles.gate}>
          <span className={styles.gateMark}>
            <OrbitMark size={30} durationSeconds={1.6} />
          </span>
          <p>Loading…</p>
        </div>
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<AuthFallback />}>
      <AuthPage engines={wiredEngineLabels()} />
    </Suspense>
  );
}
