import type { Metadata } from "next";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import { CONTACT, LEGAL } from "@/app/components/site/site-config";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How ClerAEO AI collects, uses and protects your information.",
  alternates: { canonical: "/privacy" },
};

/**
 * Baseline privacy policy. Factually scoped to what the product actually does
 * today (see site-config LEGAL for entity placeholders). Not a substitute for
 * counsel review — flagged to the owner at launch.
 */
export default function PrivacyPage() {
  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav />
      <div className="site-legal">
        <h1>Privacy Policy</h1>
        <p>
          Effective {LEGAL.effectiveDate}. This policy explains how {LEGAL.entity}{" "}
          (&ldquo;we&rdquo;, &ldquo;us&rdquo;) handles information collected through
          cleraeoai.com and the ClerAEO AI product.
        </p>

        <h2>What we collect</h2>
        <ul>
          <li>
            Contact details you submit — email address, name, company, website —
            when you request a demo, a free scan, unlock the findings of the free
            AI readiness check, or join a mailing list.
          </li>
          <li>
            The website address you enter into the free AI readiness check. The
            check itself fetches only pages that are already public at that
            address and queries no AI models; the address is stored alongside your
            request so we can send you the findings.
          </li>
          <li>
            Account and workspace data when you use the product: your brand name,
            domain, tracked prompts, competitors, and the scan results we generate
            for you.
          </li>
          <li>
            Basic technical information with form submissions (IP address and
            browser user-agent) used for rate-limiting and abuse prevention.
          </li>
        </ul>

        <h2>What we do with it</h2>
        <ul>
          <li>Run the scans and analyses you request and deliver the results.</li>
          <li>Respond to demo and contact requests.</li>
          <li>Operate, secure and improve the service.</li>
        </ul>
        <p>
          We do not sell your personal information. We do not use your workspace
          data to market to your competitors.
        </p>

        <h2>Third parties we rely on</h2>
        <p>
          Your data is processed by the infrastructure we run on: Supabase
          (database and authentication), our hosting provider, and the AI model
          APIs (OpenAI, Anthropic) used to run scans. Scan prompts sent to model
          APIs describe your brand and category; they do not include your contact
          details. If you book a call via our scheduling link, Calendly processes
          the details you enter there under its own policy.
        </p>

        <h2>Retention</h2>
        <p>
          Contact submissions are kept until you ask us to delete them. Workspace
          data is kept while your account is active and deleted on request when
          you close it.
        </p>

        <h2>Your rights</h2>
        <p>
          You can request a copy of the personal data we hold about you, ask us to
          correct it, or ask us to delete it by emailing{" "}
          <a href={`mailto:${CONTACT.general}`}>{CONTACT.general}</a>. We respond
          to verified requests within 30 days.
        </p>

        <h2>Cookies</h2>
        <p>
          The marketing site sets no tracking cookies. The product uses strictly
          necessary cookies for authentication. Your theme preference is stored
          locally in your browser and never sent to us.
        </p>

        <h2>Changes</h2>
        <p>
          If this policy changes materially we will update the effective date above
          and note the change on this page.
        </p>

        <h2>Contact</h2>
        <p>
          Privacy questions: <a href={`mailto:${CONTACT.general}`}>{CONTACT.general}</a>
        </p>
      </div>
      <SiteFooter />
    </main>
  );
}
