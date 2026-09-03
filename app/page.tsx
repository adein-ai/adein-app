import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { redirect } from "next/navigation";

type RootPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * The product deployment is application-only. Its root is a routing gate,
 * never a second copy of the public marketing website.
 */
export default async function RootPage({ searchParams }: RootPageProps) {
  const params = await searchParams;
  const code = typeof params.code === "string" ? params.code : null;

  // Supabase can fall back to the configured Site URL. Preserve a verification
  // code that arrives at `/` and send it through the canonical exchange route.
  if (code) {
    redirect(`/auth/callback?code=${encodeURIComponent(code)}`);
  }

  const user = await getRequestUser();
  if (!user) redirect("/auth");

  const workspace = await getUserPrimaryWorkspace(user.id);
  if (!workspace?.onboardingCompleted) redirect("/onboarding");

  redirect("/app");
}
