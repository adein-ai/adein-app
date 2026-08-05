import type { MetadataRoute } from "next";
import { BRAND } from "@/app/components/site/site-config";

/**
 * Bot policy: allow the retrieval/answer bots (they are how we get cited —
 * blocking them would contradict the product itself). Keep crawlers out of the
 * app and API surfaces.
 */
export default function robots(): MetadataRoute.Robots {
  const disallow = ["/api/", "/app", "/auth", "/onboarding", "/preview"];
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow },
      // pure training crawlers — no retrieval value, no citation value
      { userAgent: "CCBot", disallow: "/" },
      { userAgent: "Bytespider", disallow: "/" },
    ],
    sitemap: `${BRAND.url}/sitemap.xml`,
  };
}
