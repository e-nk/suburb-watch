import type { MetadataRoute } from "next";

/**
 * No crawling, by anyone: search engines and AI crawlers alike. Microburbs' terms bar
 * their data from anywhere it can be indexed (clause 2.2) or collected by AI crawlers (6.1).
 * Every page also carries a noindex tag (layout.tsx), for crawlers that skip robots.txt.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
