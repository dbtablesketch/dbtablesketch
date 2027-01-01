// What the built page tells a chat or a social network about a shared link to the app.
import { readFileSync } from "node:fs";

import { expect, test } from "vitest";

import { websiteOrigin, withSharingTags } from "./page-sharing-tags.ts";

const page = readFileSync(new URL("../app.html", import.meta.url), "utf8");

/** The head of the page for the app at this base path, as the browser reads it. */
function headOf(basePath: string): string {
  const pageWithTags = withSharingTags(page, basePath);
  return pageWithTags.slice(0, pageWithTags.indexOf("</head>"));
}

/** What the one tag with this property says. */
function contentOf(head: string, property: string): string | undefined {
  const tags = [...head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)" \/>/g)];
  const found = tags.filter(([, name]) => name === property);
  expect(found, property).toHaveLength(1);
  return found[0]?.[2];
}

test("the website's app has a title, a text and a picture for shared links", () => {
  const head = headOf("/app");
  expect(contentOf(head, "og:type")).toBe("website");
  expect(contentOf(head, "og:site_name")).toBe("DBTableSketch");
  expect(contentOf(head, "og:title")).toBe("DBTableSketch: draw your database as an ER diagram");
  expect(contentOf(head, "og:description")).toMatch(/\S{2,}/);
  expect(contentOf(head, "og:url")).toBe(`${websiteOrigin}/app/`);
  expect(contentOf(head, "og:image")).toBe(`${websiteOrigin}/social-preview.png`);
  expect(contentOf(head, "og:image:width")).toBe("1200");
  expect(contentOf(head, "og:image:height")).toBe("630");
  expect(contentOf(head, "og:image:alt")).toMatch(/\S{2,}/);
  expect(contentOf(head, "twitter:card")).toBe("summary_large_image");
  expect(head).toContain(`<link rel="canonical" href="${websiteOrigin}/app/" />`);
});

test("the beta's app names its own address and the picture of its own site", () => {
  const head = headOf("/next/app");
  expect(contentOf(head, "og:url")).toBe(`${websiteOrigin}/next/app/`);
  expect(contentOf(head, "og:image")).toBe(`${websiteOrigin}/next/social-preview.png`);
});

test("the page has no plain description, since the tools pages write their own", () => {
  expect(headOf("/app")).not.toContain('name="description"');
});

test("a server's app stays as it is", () => {
  expect(withSharingTags(page, "")).toBe(page);
});

test("the tags have the website's own domain", () => {
  const siteAddressFile = new URL("../../../../website/lib/site-address.ts", import.meta.url);
  expect(readFileSync(siteAddressFile, "utf8")).toContain(`siteOrigin = "${websiteOrigin}"`);
});

test("a page without the tags' place stops the build", () => {
  expect(() => withSharingTags("<html></html>", "/app")).toThrow("shared links");
});
