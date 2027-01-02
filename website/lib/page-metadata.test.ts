import { expect, test } from "bun:test";

import { examplePages, examplePath, examplesOverview } from "./examples/example-pages";
import { pageMetadata, siteDescription, siteTitle } from "./page-metadata";
import { referencePagesOf } from "./reference/reference-pages";
import { searchPages } from "./search-pages/search-pages";
import { pageAddress, siteAddress } from "./site-address";
import { sitemapPages } from "./sitemap-pages";
import { appStructuredData, structuredDataText } from "./structured-data";

test("the site's title and description fit into a search result", () => {
  expect(siteTitle.length).toBeLessThanOrEqual(60);
  expect(siteDescription.length).toBeLessThanOrEqual(160);
});

test("a page has one address, the same for search engines and link previews", () => {
  const metadata = pageMetadata({ path: "/changelog", title: "Changelog", description: "News." });
  expect(metadata.alternates?.canonical).toBe(`${siteAddress}/changelog/`);
  expect(metadata.openGraph).toMatchObject({
    title: "Changelog | DBTableSketch",
    description: "News.",
    url: `${siteAddress}/changelog/`,
  });
  // The start page keeps the title of the whole site.
  expect(pageMetadata({ path: "/" }).title).toBeUndefined();
  expect(pageMetadata({ path: "/" }).openGraph).toMatchObject({ title: siteTitle });
  expect(pageAddress("/")).toBe(`${siteAddress}/`);
});

test("search results may show a large picture of the stable site, and the beta stays out of them", () => {
  const channelBefore = process.env.SITE_CHANNEL;
  try {
    process.env.SITE_CHANNEL = "stable";
    expect(pageMetadata({ path: "/" }).robots).toMatchObject({
      index: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    });
    // The layout's noindex is the beta's only word.
    process.env.SITE_CHANNEL = "beta";
    expect(pageMetadata({ path: "/" })).not.toHaveProperty("robots");
  } finally {
    process.env.SITE_CHANNEL = channelBefore ?? "";
  }
});

test("the sitemap has every page once, and Download only while there is one", () => {
  const docsPages = [
    { path: "/docs", lastModified: "2026-12-30" },
    { path: "/docs/getting-started" },
  ];
  const withRelease = sitemapPages({
    docsPages,
    newestReleaseDate: "2026-12-29",
    hasDownloadPage: true,
    referencePages: [],
  });
  expect(withRelease.map((page) => page.url)).toEqual(
    [
      "/",
      "/download/",
      "/changelog/",
      "/sponsor/",
      "/privacy/",
      ...searchPages.map(({ path }) => path),
      examplesOverview.path,
      ...examplePages.map(({ id }) => examplePath(id)),
      "/docs/",
      "/docs/getting-started/",
    ].map(pageAddress),
  );
  expect(withRelease[1]!.lastModified).toBe("2026-12-29");
  // A docs page has its own day, and none where it is not known.
  expect(withRelease.at(-2)).toEqual({ url: pageAddress("/docs/"), lastModified: "2026-12-30" });
  expect(withRelease.at(-1)).toEqual({ url: pageAddress("/docs/getting-started/") });

  const withoutRelease = sitemapPages({
    docsPages: [{ path: "/docs" }],
    newestReleaseDate: null,
    hasDownloadPage: false,
    referencePages: [],
  });
  expect(withoutRelease.some((page) => page.url.includes("download"))).toBe(false);
  expect(withoutRelease.every((page) => page.lastModified === undefined)).toBe(true);
});

test("WS-08.3 the sitemap has the reference pages the site has", () => {
  const referencePages = referencePagesOf({
    version: "0.5.0",
    openApiText: null,
    mcpToolsText: "{}",
  });
  const pages = sitemapPages({
    docsPages: [],
    newestReleaseDate: "2026-12-29",
    hasDownloadPage: true,
    referencePages,
  });
  expect(pages).toContainEqual({ url: pageAddress("/mcp/"), lastModified: "2026-12-29" });
  expect(pages.map((page) => page.url)).not.toContain(pageAddress("/api/"));
});

test("the structured data names the shown release, and cannot end its script element", () => {
  const appOf = (release: { version: string } | null) =>
    appStructuredData(release)["@graph"].find((entry) => entry["@type"] === "SoftwareApplication")!;
  const app = appOf({ version: "0.1.0-beta.3" });
  expect(app).toMatchObject({ "@type": "SoftwareApplication", softwareVersion: "0.1.0-beta.3" });
  expect(app).toMatchObject({ license: "https://www.apache.org/licenses/LICENSE-2.0" });
  expect(appOf(null)).not.toHaveProperty("softwareVersion");
  expect(structuredDataText({ name: "</script>" })).not.toContain("</script>");
});
