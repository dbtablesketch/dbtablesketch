"use client";

import { Banner } from "fumadocs-ui/components/banner";
import { usePathname } from "next/navigation";

import { badgeClassName } from "@/components/control-styles";
import { basePath } from "@/lib/base-path";
import { stablePageAddress } from "@/lib/stable-page";
import { cn } from "@/lib/utils";

/**
 * On every page of the beta under /next/ (WS-04.1): what the reader is looking at, and the way to
 * the stable page. A plain anchor, since the stable site is a build of its own. It cannot be
 * closed, so nobody takes the beta's docs for those of their release.
 */
export function BetaBanner({ stableDocsPages }: { stableDocsPages: string[] }) {
  const pagePath = usePathname();
  return (
    <Banner
      role="region"
      aria-label="About this version"
      height="2.5rem"
      className="gap-3 border-b bg-blueprint-soft text-fd-foreground"
      data-testid="beta-banner"
    >
      <span className={cn(badgeClassName, "bg-fd-background")}>Beta</span>
      <span className="max-sm:hidden">This is what the next release will have.</span>
      <a
        className="underline underline-offset-4 hover:text-blueprint"
        href={stablePageAddress(basePath, pagePath, stableDocsPages)}
      >
        Go to the stable version
      </a>
    </Banner>
  );
}
