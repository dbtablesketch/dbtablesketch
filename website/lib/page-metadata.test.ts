import { expect, test } from "bun:test";

import { pageMetadata, siteDescription, siteTitle } from "./page-metadata";
import { referencePagesOf } from "./reference/reference-pages";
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
    title: "Changelog",
    description: "News.",
    url: `${siteAddress}/changelog/`,
  });
  // The start page keeps the title of the whole site.
  expect(pageMetadata({ path: "/" }).title).toBeUndefined();
  expect(pageAddress("/")).toBe(`${siteAddress}/`);
});

test("the sitemap has every page once, and Download only while there is one", () => {
  const docsPaths = ["/docs", "/docs/getting-started"];
  const withRelease = sitemapPages({
    docsPaths,
    newestReleaseDate: "2026-12-29",
    hasDownloadPage: true,
    referencePages: [],
  });
  expect(withRelease.map((page) => page.url)).toEqual(
    ["/", "/download/", "/changelog/", "/privacy/", "/docs/", "/docs/getting-started/"].map(
      pageAddress,
    ),
  );
  expect(withRelease[1]!.lastModified).toBe("2026-12-29");

  const withoutRelease = sitemapPages({
    docsPaths,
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
    docsPaths: [],
    newestReleaseDate: "2026-12-29",
    hasDownloadPage: true,
    referencePages,
  });
  expect(pages).toContainEqual({ url: pageAddress("/mcp/"), lastModified: "2026-12-29" });
  expect(pages.map((page) => page.url)).not.toContain(pageAddress("/api/"));
});

test("the structured data names the shown release, and cannot end its script element", () => {
  const app = appStructuredData({ version: "0.1.0-beta.3" })["@graph"][1]!;
  expect(app).toMatchObject({ "@type": "SoftwareApplication", softwareVersion: "0.1.0-beta.3" });
  expect(app).toMatchObject({ license: "https://www.apache.org/licenses/LICENSE-2.0" });
  expect(appStructuredData(null)["@graph"][1]!).not.toHaveProperty("softwareVersion");
  expect(structuredDataText({ name: "</script>" })).not.toContain("</script>");
});
