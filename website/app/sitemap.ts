import type { MetadataRoute } from "next";

import { contentRoot } from "@/lib/content-root";
import { readDocsChangeDates } from "@/lib/docs/docs-change-dates";
import { loadShownRelease } from "@/lib/download/load-shown-release";
import { loadReferencePages } from "@/lib/reference/reference-pages";
import { sitemapPages } from "@/lib/sitemap-pages";
import { source } from "@/lib/source";

// Written once at export time as out/sitemap.xml.
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const shownRelease = loadShownRelease();
  const changeDates = readDocsChangeDates(contentRoot());
  return sitemapPages({
    docsPages: source.getPages().map((docsPage) => {
      const lastModified = changeDates.get(docsPage.path);
      return { path: docsPage.url, ...(lastModified === undefined ? {} : { lastModified }) };
    }),
    newestReleaseDate: shownRelease?.releaseDate ?? null,
    hasDownloadPage: shownRelease !== null,
    referencePages: loadReferencePages(),
  });
}
