import type { Metadata } from "next";
import "../landing.css";

export const metadata: Metadata = {
  title: {
    absolute: "CleraEO — Coming Soon",
  },
  description:
    "See how your brand shows up across ChatGPT, Perplexity, Gemini, Claude, and Copilot.",
};

export default function MarketingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
