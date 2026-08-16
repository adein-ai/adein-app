import { Suspense } from "react";
import { OrbitMark } from "@/app/components/OrbitMark";
import AuthPage from "./AuthForm";
import styles from "./styles.module.css";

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
      <AuthPage />
    </Suspense>
  );
}
