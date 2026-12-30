import type { MetadataRoute } from "next";

import { loadShownRelease } from "@/lib/download/load-shown-release";
import { loadReferencePages } from "@/lib/reference/reference-pages";
import { sitemapPages } from "@/lib/sitemap-pages";
import { source } from "@/lib/source";

// Written once at export time as out/sitemap.xml.
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const shownRelease = loadShownRelease();
  return sitemapPages({
    docsPaths: source.getPages().map((docsPage) => docsPage.url),
    newestReleaseDate: shownRelease?.releaseDate ?? null,
    hasDownloadPage: shownRelease !== null,
    referencePages: loadReferencePages(),
  });
}
