import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Sofia_Sans, Manrope } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-mono",
});

// Design-system fonts (Turn 8b): Sofia Sans is the app face, Manrope reserved
// for numeric/display fallbacks. Self-hosted via next/font to satisfy the CSP.
const sofiaSans = Sofia_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sofia",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  title: {
    default: "CleraEO",
    template: "%s | CleraEO",
  },
  description:
    "Track and improve how your brand appears across AI search engines.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${sofiaSans.variable} ${manrope.variable}`}
      // The marketing site's pre-paint theme script toggles a class on <html>
      // before hydration (see app/(marketing)/preview/layout.tsx) — same
      // pattern as next-themes, and this is its standard companion.
      suppressHydrationWarning
    >
      <body>{children}</body>
    </html>
  );
}
