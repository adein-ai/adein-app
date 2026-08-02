import type { Metadata } from "next";
import { AiReadinessCheck } from "./AiReadinessCheck";
import "../dashboard.css";

/* Public lead magnet — /ai-readiness. No auth, no storage; static checks only
   (see /api/public/ai-readiness). This URL is meant to be linked from the
   marketing site and shown after account creation. */

export const metadata: Metadata = {
  title: {
    absolute: "Free AI Readiness Check — CleraEO",
  },
  description:
    "Is AI recommending your brand — or your competitor? Free 30-second check of any website. No signup, no credit card.",
};

export default function AiReadinessPage() {
  return (
    <div className="dashboard-page" data-theme="dark">
      <AiReadinessCheck />
    </div>
  );
}
