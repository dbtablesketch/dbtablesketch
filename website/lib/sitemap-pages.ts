// The pages of the site for `/sitemap.xml`: only pages that exist and that a search should find.
// The files for AI agents and the app, which draws itself in the browser, are not in it.
import { pageAddress } from "./site-address";

export type SitemapPage = { url: string; lastModified?: string };

export function sitemapPages({
  docsPaths,
  newestReleaseDate,
  hasDownloadPage,
}: {
  docsPaths: string[];
  /** The day of the newest release, when these pages last changed for sure. */
  newestReleaseDate: string | null;
  hasDownloadPage: boolean;
}): SitemapPage[] {
  const releaseDate = newestReleaseDate === null ? {} : { lastModified: newestReleaseDate };
  return [
    { url: pageAddress("/") },
    ...(hasDownloadPage ? [{ url: pageAddress("/download/"), ...releaseDate }] : []),
    { url: pageAddress("/changelog/"), ...releaseDate },
    ...docsPaths.map((path) => ({ url: pageAddress(path) })),
  ];
}
