import type { Metadata } from "next";
import { ScanRequest } from "@/app/components/site/ScanRequest";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";

export const metadata: Metadata = {
  title: "Free AI visibility scan",
  description:
    "See how AI answer engines describe and rank your brand. Free scan across ChatGPT and Claude — results to your inbox within 24 hours, no signup.",
  alternates: { canonical: "/first-scan" },
};

const STEPS = [
  {
    num: "01 SCAN",
    body: "We ask each engine the questions your buyers ask, and read the answers.",
  },
  {
    num: "02 SCORE",
    body: "You get an AEO visibility scorecard: share of voice, position and sentiment.",
  },
  {
    num: "03 ACT",
    body: "See the prompts where competitors own the answer, and how to win them back.",
  },
];

export default function FirstScanPage() {
  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav active="Free scan" />

      <section className="site-page-head">
        <p className="site-page-eyebrow site-mono">FREE · NO SIGNUP · RESULTS BY EMAIL</p>
        <h1 className="site-page-title">Your first scan.</h1>
        <p className="site-page-lead">
          See exactly how AI answer engines describe and rank your brand today. One
          scorecard, real answers, zero guesswork — delivered to your inbox within 24
          hours.
        </p>
      </section>

      <section className="site-page-section" style={{ maxWidth: 1040 }}>
        <ScanRequest />

        <div className="site-scan-steps">
          {STEPS.map((s) => (
            <div key={s.num}>
              <p className="site-mono">{s.num}</p>
              <p>{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
