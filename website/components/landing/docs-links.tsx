import type { CSSProperties } from "react";

import { basePath } from "@/lib/base-path";
import { searchPageById, type SearchPageId } from "@/lib/search-pages/search-pages";

import { ArrowLinkButton } from "./arrow-link-button";

type DocsLink = {
  /** The docs page, from the site's root: `/docs/editor/import/`. */
  docsPath: string;
  /** Where the link goes, in words that are clear without the text around it. */
  label: string;
};

type DocsLinksProps = {
  /** Pages about the section's own subject (#1586), before the docs. */
  searchPageIds?: readonly SearchPageId[];
  links?: readonly DocsLink[];
  tint: CSSProperties;
};

/** The ways from a section to the pages that say more. */
export function DocsLinks({ searchPageIds = [], links = [], tint }: DocsLinksProps) {
  return (
    <div className="mt-5 flex flex-wrap gap-3 sm:mt-6">
      {searchPageIds.map(searchPageById).map(({ id, path, name }) => (
        <ArrowLinkButton key={id} href={`${basePath}${path}`} tint={tint}>
          {name}
        </ArrowLinkButton>
      ))}
      {links.map(({ docsPath, label }) => (
        <ArrowLinkButton key={docsPath} href={`${basePath}${docsPath}`} tint={tint}>
          {label}
        </ArrowLinkButton>
      ))}
    </div>
  );
}
