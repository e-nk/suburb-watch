import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { OPEN_GRAPH_BASE } from "@/lib/site";

import "./globals.css";

// Geist for text; JetBrains Mono (self-hosted via @fontsource) for figures, set in globals.css.

/**
 * The site's public address, for absolute links in share previews. Vercel sets
 * VERCEL_PROJECT_PRODUCTION_URL on its own; NEXT_PUBLIC_SITE_URL overrides it (a custom domain).
 */
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

const description =
  "Buying, selling, investing or keeping an eye on your place: see where a suburb's prices have been, where they're heading, and what it takes to buy.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Suburb Watch", template: "%s · Suburb Watch" },
  description,
  openGraph: { ...OPEN_GRAPH_BASE, description },
  twitter: { card: "summary_large_image" },
  // Private preview on test data: never indexed (see robots.ts).
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
