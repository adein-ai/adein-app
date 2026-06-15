import type { Metadata } from "next";
import "../dashboard.css";

export const metadata: Metadata = {
  title: {
    absolute: "CleraEO — AI Visibility Dashboard",
  },
  description:
    "Track how your brand appears across ChatGPT, Perplexity, Gemini, Claude, and Copilot.",
};

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <div className="dashboard-page">{children}</div>;
}
