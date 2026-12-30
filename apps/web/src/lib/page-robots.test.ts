// What the built page tells search engines (WS-04.4).
import { readFileSync } from "node:fs";

import { expect, test } from "vitest";

import { withRobotsOfSite } from "./page-robots.ts";

const page = readFileSync(new URL("../app.html", import.meta.url), "utf8");

test("WS-04.4 the app of the beta's site has noindex in its head", () => {
  const betaPage = withRobotsOfSite(page, "/dbtablesketch/next/app");
  const tag = '<meta name="robots" content="noindex" />';
  expect(betaPage.split(tag)).toHaveLength(2);
  expect(betaPage.indexOf(tag)).toBeLessThan(betaPage.indexOf("</head>"));
});

test("WS-04.4 the app at the root of the site, and a server's, stay as they are", () => {
  for (const basePath of ["/dbtablesketch/app", "/app", ""]) {
    expect(withRobotsOfSite(page, basePath)).toBe(page);
  }
});

test("a page without the element's place stops the build", () => {
  expect(() => withRobotsOfSite("<html></html>", "/next/app")).toThrow("robots");
});
