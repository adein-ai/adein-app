import { redirect } from "next/navigation";

// Stable URL for the Methodology page. The dashboard is one shell that routes
// hubs and tabs through ?section=&tab=, so this path hands off to the
// Workspace hub's Methodology tab rather than mounting a second shell.
export default function MethodologyPage() {
  redirect("/app?section=workspace&tab=methodology");
}
