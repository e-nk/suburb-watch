import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import "./globals.css";

// Placeholder typefaces (self-hosted). Final type choice comes from Figma.

export const metadata: Metadata = {
  title: "Suburb Watch",
  description: "Weekly suburb forecasts with honest uncertainty",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
