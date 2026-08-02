import type { Metadata } from "next";
import "../../site.css";
import { BRAND } from "@/app/components/site/site-config";

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.url),
  title: {
    default: `${BRAND.name} — ${BRAND.tagline}`,
    template: `%s | ${BRAND.name}`,
  },
  description: BRAND.description,
  robots: {
    // The site is not public yet — keep the preview out of every index.
    index: false,
    follow: false,
  },
  openGraph: {
    siteName: BRAND.name,
    type: "website",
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

export default function SiteLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      {children}
    </>
  );
}
