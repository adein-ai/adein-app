"use client";
// Styles and theme for the command center live here, not in the layout, so the 404 a non-operator
// receives is byte-for-byte the site's ordinary 404: no admin CSS chunk, no theme provider.
import type { ReactNode } from "react";
import { ThemeProvider } from "@/app/components/dashboard/ThemeProvider";
import "../dashboard.css";
import "./admin.css";

export function AdminShell({ children }: { children: ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>;
}
