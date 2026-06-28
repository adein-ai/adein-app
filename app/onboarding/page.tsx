"use client";

import { apiFetch, redirectToAuth } from "@/lib/auth-client";
import type {
  OnboardingCompetitorInput,
  OnboardingSocialInput,
} from "@/lib/types";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./styles.module.css";

type Step = 1 | 2 | 3 | 4 | 5;

const INDUSTRY_OPTIONS = [
  "E-commerce & retail",
  "SaaS / Software",
  "Healthcare",
  "Finance",
  "Education",
  "Real estate",
  "Travel",
  "Food & beverage",
  "Other",
];

const SOCIAL_PLATFORMS: Array<OnboardingSocialInput["platform"]> = [
  "linkedin",
  "x",
  "instagram",
  "youtube",
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [workspaceName, setWorkspaceName] = useState("Acme Workspace");
  const [brandName, setBrandName] = useState("Acme Corp");
  const [websiteUrl, setWebsiteUrl] = useState("https://acmecorp.com");
  const [primaryIndustry, setPrimaryIndustry] = useState("E-commerce & retail");
  const [subdomainUrl, setSubdomainUrl] = useState("https://blog.acmecorp.com");
  const [socials, setSocials] = useState<Record<string, string>>({
    linkedin: "https://linkedin.com/company/acme",
    x: "",
    instagram: "",
    youtube: "",
  });
  const [competitors, setCompetitors] = useState<OnboardingCompetitorInput[]>([
    { companyName: "RivalBrand", websiteUrl: "https://rivalbrand.com" },
    { companyName: "Globex Inc", websiteUrl: "https://globex.io" },
  ]);
  const [promptDraft, setPromptDraft] = useState(
    "What are the top e-commerce brands right now?\nWhich e-commerce brands are best for beginners?\nWhat are the best alternatives to Acme Corp?"
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await apiFetch("/api/workspace/me");
        if (!mounted) return;
        if (res.status === 401) {
          redirectToAuth();
          return;
        }
        if (!res.ok) return;

        const data = await res.json();
        if (data.onboardingCompleted && data.workspaceSlug) {
          router.replace(`/app?workspace=${encodeURIComponent(data.workspaceSlug)}`);
        }
      } finally {
        if (mounted) setChecking(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [router]);

  function nextStep() {
    setStep((current) => Math.min(5, current + 1) as Step);
  }

  function prevStep() {
    setStep((current) => Math.max(1, current - 1) as Step);
  }

  function updateCompetitor(
    index: number,
    key: keyof OnboardingCompetitorInput,
    value: string
  ) {
    setCompetitors((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [key]: value } : item))
    );
  }

  function addCompetitor() {
    setCompetitors((prev) => [...prev, { companyName: "", websiteUrl: "" }]);
  }

  function removeCompetitor(index: number) {
    setCompetitors((prev) => prev.filter((_, i) => i !== index));
  }

  async function completeOnboarding() {
    setSaving(true);
    setError(null);

    try {
      const promptLines = promptDraft
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      const socialRows: OnboardingSocialInput[] = SOCIAL_PLATFORMS.map(
        (platform) => ({
          platform,
          profileUrl: socials[platform] ?? "",
        })
      );

      const res = await apiFetch("/api/onboarding/complete", {
        method: "POST",
        body: JSON.stringify({
          workspaceName,
          brandName,
          websiteUrl,
          primaryIndustry,
          subdomainUrl,
          socials: socialRows,
          competitors,
          prompts: promptLines,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          redirectToAuth();
          return;
        }
        throw new Error(data.error ?? "Failed to complete onboarding");
      }

      const workspaceSlug = String(data.workspaceSlug ?? "").trim();
      if (!workspaceSlug) throw new Error("Workspace was not created");

      router.push(`/app?workspace=${encodeURIComponent(workspaceSlug)}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to complete onboarding");
    } finally {
      setSaving(false);
    }
  }

  if (checking) {
    return (
      <main className={styles.page}>
        <section className={styles.card}>
          <p>Loading onboarding...</p>
        </section>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.header}>
          <h1>Workspace onboarding</h1>
          <p>Step {step} of 5</p>
        </header>

        <Progress step={step} />

        {step === 1 ? (
          <div className={styles.section}>
            <h2>Brand identity</h2>
            <Field label="Workspace name">
              <input
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
              />
            </Field>
            <Field label="Brand name">
              <input value={brandName} onChange={(e) => setBrandName(e.target.value)} />
            </Field>
            <Field label="Website URL">
              <input value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} />
            </Field>
          </div>
        ) : null}

        {step === 2 ? (
          <div className={styles.section}>
            <h2>Domain & industry</h2>
            <Field label="Primary industry">
              <select
                value={primaryIndustry}
                onChange={(e) => setPrimaryIndustry(e.target.value)}
              >
                {INDUSTRY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        ) : null}

        {step === 3 ? (
          <div className={styles.section}>
            <h2>Subdomain & socials</h2>
            <Field label="Blog / subdomain URL (optional)">
              <input
                value={subdomainUrl}
                onChange={(e) => setSubdomainUrl(e.target.value)}
              />
            </Field>
            <div className={styles.grid}>
              {SOCIAL_PLATFORMS.map((platform) => (
                <Field key={platform} label={platform}>
                  <input
                    value={socials[platform] ?? ""}
                    onChange={(e) =>
                      setSocials((prev) => ({ ...prev, [platform]: e.target.value }))
                    }
                  />
                </Field>
              ))}
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className={styles.section}>
            <h2>Competitor tracking</h2>
            <div className={styles.stack}>
              {competitors.map((item, index) => (
                <div key={index} className={styles.competitorRow}>
                  <input
                    placeholder="Company name"
                    value={item.companyName}
                    onChange={(e) =>
                      updateCompetitor(index, "companyName", e.target.value)
                    }
                  />
                  <input
                    placeholder="Website"
                    value={item.websiteUrl}
                    onChange={(e) =>
                      updateCompetitor(index, "websiteUrl", e.target.value)
                    }
                  />
                  <button type="button" onClick={() => removeCompetitor(index)}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <button type="button" className={styles.secondary} onClick={addCompetitor}>
              Add competitor
            </button>
          </div>
        ) : null}

        {step === 5 ? (
          <div className={styles.section}>
            <h2>Knowledge base prompts</h2>
            <Field label="Prompt list (one prompt per line)">
              <textarea
                rows={8}
                value={promptDraft}
                onChange={(e) => setPromptDraft(e.target.value)}
              />
            </Field>
            <p className={styles.note}>
              You can edit these prompts later from the dashboard.
            </p>
          </div>
        ) : null}

        {error ? <p className={styles.error}>{error}</p> : null}

        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.secondary}
            onClick={prevStep}
            disabled={step === 1 || saving}
          >
            Back
          </button>
          {step < 5 ? (
            <button
              type="button"
              className={styles.primary}
              onClick={nextStep}
              disabled={saving}
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              className={styles.primary}
              onClick={completeOnboarding}
              disabled={saving}
            >
              {saving ? "Saving..." : "Finish setup"}
            </button>
          )}
        </footer>
      </section>
    </main>
  );
}

function Progress({ step }: { step: Step }) {
  return (
    <div className={styles.progress} aria-hidden>
      {[1, 2, 3, 4, 5].map((item) => (
        <div
          key={item}
          className={`${styles.dot} ${item === step ? styles.active : ""} ${
            item < step ? styles.done : ""
          }`}
        />
      ))}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      {children}
    </label>
  );
}
