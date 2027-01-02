// The pages of the site for `/sitemap.xml`: only pages that exist and that a search should find.
// The files for AI agents and the app, which draws itself in the browser, are not in it.
import { examplePages, examplePath, examplesOverview } from "./examples/example-pages";
import type { ReferencePage } from "./reference/reference-pages";
import { searchPages } from "./search-pages/search-pages";
import { pageAddress } from "./site-address";

export type SitemapPage = { url: string; lastModified?: string };

export function sitemapPages({
  docsPages,
  newestReleaseDate,
  hasDownloadPage,
  referencePages,
}: {
  /** The docs pages by their path, each with the day it last changed where that is known. */
  docsPages: { path: string; lastModified?: string }[];
  /** The day of the newest release, when these pages last changed for sure. */
  newestReleaseDate: string | null;
  hasDownloadPage: boolean;
  /** The reference pages the site has, made from the newest release (WS-08.3). */
  referencePages: readonly ReferencePage[];
}): SitemapPage[] {
  const releaseDate = newestReleaseDate === null ? {} : { lastModified: newestReleaseDate };
  return [
    { url: pageAddress("/") },
    ...(hasDownloadPage ? [{ url: pageAddress("/download/"), ...releaseDate }] : []),
    { url: pageAddress("/changelog/"), ...releaseDate },
    { url: pageAddress("/sponsor/") },
    { url: pageAddress("/privacy/") },
    ...searchPages.map(({ path }) => ({ url: pageAddress(path) })),
    { url: pageAddress(examplesOverview.path) },
    ...examplePages.map(({ id }) => ({ url: pageAddress(examplePath(id)) })),
    ...referencePages.map(({ path }) => ({ url: pageAddress(path), ...releaseDate })),
    ...docsPages.map(({ path, ...changeDate }) => ({ url: pageAddress(path), ...changeDate })),
  ];
}
