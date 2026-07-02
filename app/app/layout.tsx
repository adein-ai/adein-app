import type { Metadata } from "next";
import "../dashboard.css";
import "../launchpad.css";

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
  return (
    <>
      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.24.0/dist/tabler-icons.min.css"
      />
      <div className="dashboard-page">{children}</div>
    </>
  );
}
