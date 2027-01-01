import "./global.css";

import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";

import { BetaBanner } from "@/components/beta-banner";
import { UsageAnalytics } from "@/components/usage/usage-analytics";
import { basePath } from "@/lib/base-path";
import { siteDescription, siteTitle } from "@/lib/page-metadata";
import { siteOrigin } from "@/lib/site-address";
import { otherDocsPages, siteChannel } from "@/lib/site-channel";
import { siteUsageSettings } from "@/lib/usage/site-usage-settings";
import { cn } from "@/lib/utils";

// Fonts are downloaded at build time and served from this site: no requests to Google.
const bodyFont = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const headingFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap",
});
const codeFont = JetBrains_Mono({ subsets: ["latin"], variable: "--font-code", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: { default: siteTitle, template: "%s | DBTableSketch" },
  description: siteDescription,
  twitter: { card: "summary_large_image" },
  // Who searches finds the stable site's pages (WS-04.4). GitHub Pages sends no header of ours, and
  // crawlers read a robots.txt only at the root of a domain.
  ...(siteChannel() === "beta" ? { robots: { index: false } } : {}),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const usageSettings = siteUsageSettings();
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(bodyFont.variable, headingFont.variable, codeFont.variable)}
    >
      <head>
        {/* Sends deep app links from the 404 page to the app; see public/app-redirect.js. */}
        <script src={`${basePath}/app-redirect.js`} data-base-path={basePath} />
      </head>
      <body className="flex min-h-screen flex-col font-sans">
        <RootProvider
          search={{
            // Static export: the index is prebuilt by app/api/search/route.ts.
            options: { type: "static", api: `${basePath}/api/search` },
          }}
        >
          {siteChannel() === "beta" && <BetaBanner stableDocsPages={otherDocsPages()} />}
          {children}
          {usageSettings !== null && <UsageAnalytics {...usageSettings} />}
        </RootProvider>
      </body>
    </html>
  );
}
