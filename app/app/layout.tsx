import type { Metadata } from "next";
import { ThemeProvider } from "@/app/components/dashboard/ThemeProvider";
import "../dashboard.css";
import "../ds.css";
import "../launchpad.css";

export const metadata: Metadata = {
  title: {
    absolute: "Adein, AI Visibility Dashboard",
  },
  description:
    "Track how your brand appears across ChatGPT, Perplexity, Gemini, Claude, and Copilot.",
};

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      {/* Vendored locally (public/tabler), the CDN link was blocked by our
          CSP (style-src 'self'), which silently disabled every ti-* icon. */}
      <link rel="stylesheet" href="/tabler/tabler-icons.min.css" />
      {/* The approved design system (design-system/) is dark only. */}
      <ThemeProvider forced="dark">{children}</ThemeProvider>
    </>
  );
}
