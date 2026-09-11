import type { Metadata } from "next";
import { ThemeProvider } from "@/app/components/dashboard/ThemeProvider";
import "../dashboard.css";
import "./admin.css";

// No title here: the 404 a non-operator sees renders inside this layout, and a tab title would
// confirm the route exists.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <ThemeProvider>{children}</ThemeProvider>;
}
