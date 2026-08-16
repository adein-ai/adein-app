import type { Metadata } from "next";
import { ThemeProvider } from "@/app/components/dashboard/ThemeProvider";
import "../dashboard.css";

/* Auth is the door to the product, so it runs on the same token layer and
   theme as the dashboard, exactly like onboarding. Without this the module's
   var(--ink-*) tokens resolve to nothing and the page renders unstyled. */

export const metadata: Metadata = {
  title: {
    absolute: "Sign in to ClerAEO",
  },
  description:
    "Log in or create your ClerAEO workspace to track how AI answer engines describe your brand.",
};

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // No ti-* icons on this screen, so the icon sheet is deliberately not
  // loaded here, the sign-in form shouldn't block on it.
  return <ThemeProvider>{children}</ThemeProvider>;
}
