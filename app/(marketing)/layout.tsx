import type { Metadata } from "next";
import "../site.css";
import { BRAND } from "@/app/components/site/site-config";

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.url),
  title: {
    absolute: `${BRAND.name} — ${BRAND.tagline}`,
    template: `%s | ${BRAND.name}`,
  },
  description: BRAND.description,
  openGraph: {
    siteName: BRAND.name,
    type: "website",
    url: BRAND.url,
    title: `${BRAND.name} — ${BRAND.tagline}`,
    description: BRAND.description,
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND.name} — ${BRAND.tagline}`,
    description: BRAND.description,
  },
};

/**
 * Applies the stored theme before first paint so a light-mode visitor never
 * sees a dark flash (or vice versa). Dark is the default. Runs as a plain
 * inline script — the CSP allows 'unsafe-inline', which Next needs anyway.
 */
const THEME_SCRIPT = `try{var t=localStorage.getItem("cleraeo-site-theme");document.documentElement.classList.toggle("site-dark",t!=="light")}catch(e){document.documentElement.classList.add("site-dark")}`;

/** Organization + WebSite entities for search and answer engines. */
const ORG_JSONLD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${BRAND.url}/#org`,
      name: BRAND.name,
      url: BRAND.url,
      description: BRAND.description,
      email: "hello@cleraeoai.com",
      // The orbital mark, generated from the shared geometry at app/icon.tsx —
      // 512px, which clears the ≥112px minimum answer engines look for.
      logo: {
        "@type": "ImageObject",
        url: `${BRAND.url}/icon`,
        width: 512,
        height: 512,
      },
    },
    {
      "@type": "WebSite",
      "@id": `${BRAND.url}/#site`,
      name: BRAND.name,
      url: BRAND.url,
      publisher: { "@id": `${BRAND.url}/#org` },
    },
  ],
});

export default function MarketingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: ORG_JSONLD }}
      />
      {children}
    </>
  );
}
