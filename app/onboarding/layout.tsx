import type { Metadata } from "next";
import { ThemeProvider } from "@/app/components/dashboard/ThemeProvider";
import "../dashboard.css";

/* Onboarding is the first surface a customer ever sees, so it runs on the
   same token layer and theme as the dashboard — walking in should feel like
   walking into the product, not a separate signup form. */

export const metadata: Metadata = {
  title: {
    absolute: "Set up your brand — CleraEO",
  },
  description:
    "Two minutes to start tracking how AI assistants answer questions about your brand.",
};

export default function OnboardingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // No ti-* icons are used in this flow, so the icon sheet is deliberately
  // not loaded here — the first screen shouldn't block on it.
  return <ThemeProvider>{children}</ThemeProvider>;
}
