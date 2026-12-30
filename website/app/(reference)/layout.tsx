import { HomeLayout } from "fumadocs-ui/layouts/home";
import type { ReactNode } from "react";

import { selfHostedTint } from "@/components/landing/table-tint";
import { SiteFooter } from "@/components/site-footer";
import { loadStarCount } from "@/lib/community/star-count";
import { baseOptions, homeLayoutClassName } from "@/lib/layout.shared";

/** The reference pages, `/api/` and `/mcp/` (WS-08), which describe one's own server. */
export default function ReferenceLayout({ children }: { children: ReactNode }) {
  return (
    <HomeLayout {...baseOptions(loadStarCount())} className={homeLayoutClassName}>
      <div
        className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-14 px-4 pt-12 pb-20 sm:pt-16"
        style={selfHostedTint}
      >
        {children}
      </div>
      <SiteFooter />
    </HomeLayout>
  );
}
