import { GitHubLogoIcon } from "@radix-ui/react-icons";
import Link from "next/link";

import { DbTableSketchLogo } from "@/components/dbtablesketch-logo";
import { FooterWordmark } from "@/components/footer-wordmark";
import {
  bugReportUrl,
  discussionsUrl,
  featureRequestUrl,
  repositoryUrl,
  supportAddress,
} from "@/lib/community-links";
import { loadShownRelease } from "@/lib/download/load-shown-release";
import { examplesOverview } from "@/lib/examples/example-pages";
import { appUrl, basePath } from "@/lib/layout.shared";
import { loadReferencePages } from "@/lib/reference/reference-pages";
import { searchPages } from "@/lib/search-pages/search-pages";

type FooterLink = {
  label: string;
  href: string;
  /** A plain link: GitHub and the app are outside the Next.js site. */
  isExternal?: boolean;
  /** Shown only when the build has a release, since /download/ is built only then (WS-07). */
  needsRelease?: boolean;
};

const footerColumns: { heading: string; links: FooterLink[] }[] = [
  {
    heading: "Product",
    links: [
      { label: "Open the app", href: appUrl, isExternal: true },
      { label: "Download", href: "/download", needsRelease: true },
      { label: "Changelog", href: "/changelog" },
      // Where the answer to the usage analytics is changed (WS-11.3).
      { label: "Privacy", href: "/privacy" },
    ],
  },
  {
    heading: "Tools",
    links: [...searchPages, examplesOverview].map(({ name, path }) => ({
      label: name,
      href: path,
    })),
  },
  {
    heading: "Docs",
    links: [
      { label: "Introduction", href: "/docs" },
      { label: "Getting started", href: "/docs/getting-started" },
    ],
  },
  {
    heading: "Community",
    links: [
      { label: "Discussions", href: discussionsUrl, isExternal: true },
      { label: "Report an issue", href: bugReportUrl, isExternal: true },
      { label: "Request a feature", href: featureRequestUrl, isExternal: true },
      { label: "Star on GitHub", href: repositoryUrl, isExternal: true },
      ...(supportAddress === null
        ? []
        : [{ label: "Support the project", href: supportAddress, isExternal: true }]),
    ],
  },
];

const footerLinkClassName =
  "inline-flex items-center py-3 text-fd-muted-foreground transition-colors hover:text-blueprint sm:py-1.5";

function FooterLinkItem({ footerLink }: { footerLink: FooterLink }) {
  if (footerLink.isExternal) {
    return (
      <a href={footerLink.href} className={footerLinkClassName}>
        {footerLink.label}
      </a>
    );
  }
  return (
    <Link href={footerLink.href} className={footerLinkClassName}>
      {footerLink.label}
    </Link>
  );
}

/**
 * The columns with the reference pages the site has (WS-08.3). They are plain links, since a Next
 * link would load the whole of such a page, which is large, from every page with the footer.
 */
function shownColumns(): typeof footerColumns {
  const referenceLinks = loadReferencePages().map(({ name, path }) => ({
    label: name,
    href: `${basePath}${path}`,
    isExternal: true,
  }));
  return footerColumns.map((footerColumn) =>
    footerColumn.heading === "Docs"
      ? { ...footerColumn, links: [...footerColumn.links, ...referenceLinks] }
      : footerColumn,
  );
}

/** The site footer: the project, then one open column per link group, and the drawn name. */
export function SiteFooter() {
  const hasRelease = loadShownRelease() !== null;
  return (
    <footer className="border-t border-fd-border/60">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-12 pb-10 text-sm sm:pt-16 lg:grid-cols-[1fr_2fr]">
        <div className="flex flex-col items-start gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <DbTableSketchLogo className="size-8 rounded-lg" />
            <span className="text-lg font-semibold tracking-tight">DBTableSketch</span>
          </Link>
          <p className="max-w-xs leading-6 text-fd-muted-foreground">
            Design your database on a canvas or in code, right in your browser.
          </p>
          <a
            href={repositoryUrl}
            aria-label="DBTableSketch on GitHub"
            className="flex size-11 items-center justify-center rounded-xl bg-blueprint/10 text-blueprint transition-colors hover:bg-blueprint/20 sm:size-9"
          >
            <GitHubLogoIcon aria-hidden="true" className="size-4" />
          </a>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
          {shownColumns().map((footerColumn) => (
            <div key={footerColumn.heading}>
              <h2 className="mb-1.5 font-semibold sm:mb-2.5">{footerColumn.heading}</h2>
              <ul>
                {footerColumn.links
                  .filter((footerLink) => hasRelease || !footerLink.needsRelease)
                  .map((footerLink) => (
                    <li key={footerLink.label}>
                      <FooterLinkItem footerLink={footerLink} />
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <p className="mx-auto w-full max-w-6xl px-4 pb-8 font-mono text-xs text-fd-muted-foreground">
        -- open source under the Apache License 2.0; every feature is free
      </p>
      <FooterWordmark />
    </footer>
  );
}
