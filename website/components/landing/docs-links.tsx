import type { CSSProperties } from "react";

import { basePath } from "@/lib/base-path";

import { ArrowLinkButton } from "./arrow-link-button";

type DocsLink = {
  /** The docs page, from the site's root: `/docs/editor/import/`. */
  docsPath: string;
  /** Where the link goes, in words that are clear without the text around it. */
  label: string;
};

/** The ways from a section to the docs pages that say more. */
export function DocsLinks({ links, tint }: { links: readonly DocsLink[]; tint: CSSProperties }) {
  return (
    <div className="mt-5 flex flex-wrap gap-3 sm:mt-6">
      {links.map(({ docsPath, label }) => (
        <ArrowLinkButton key={docsPath} href={`${basePath}${docsPath}`} tint={tint}>
          {label}
        </ArrowLinkButton>
      ))}
    </div>
  );
}
