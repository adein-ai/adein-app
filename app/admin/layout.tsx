import type { Metadata } from "next";

// Deliberately bare: no title, no CSS, no providers. A non-operator's 404 renders inside this
// layout and must not differ from any other 404. Pages wrap themselves in AdminShell after the
// operator check passes.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <>{children}</>;
}
