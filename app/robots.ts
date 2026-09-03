import type { MetadataRoute } from "next";

/**
 * This deployment is the authenticated product, not the public website.
 * cleraeoai.com owns public crawling policy and discovery metadata.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
  };
}
