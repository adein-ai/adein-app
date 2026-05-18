import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "theAEO — Check Your LLM Visibility",
  description:
    "See how visible your brand is when people ask AI assistants discovery questions in your category.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
