import "./global.css";

import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";

import { basePath } from "@/lib/base-path";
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
  // Link previews need whole addresses; the Pages host also answers for the site's other domain.
  metadataBase: new URL("https://shibbirweb.github.io"),
  title: {
    default: "DBTableSketch: design your database on a canvas or in code",
    template: "%s | DBTableSketch",
  },
  description:
    "An open source database diagram tool: draw tables and relationships on a canvas or write them as DBML, import a SQL dump, DBML or a Rails schema.rb and export SQL, DBML, JSON or an image, all in your browser.",
  openGraph: {
    type: "website",
    siteName: "DBTableSketch",
    images: [
      {
        url: `${basePath}/social-preview.png`,
        width: 1200,
        height: 630,
        alt: "DBTableSketch: design your database on a canvas or in code",
      },
    ],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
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
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
