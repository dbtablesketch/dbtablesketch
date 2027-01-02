// Which places of a built site link a reference page (WS-08.3), shared by the builds with neither
// file, one and both.
import type { APIRequestContext } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { siteOrigin } from "../../lib/site-address";
import { siteStartPaths } from "./site-crawl";

/** The docs as one text, which has the docs' own words and no link of the site. */
const fullDocsPath = `${basePath}/llms-full.txt`;

/** Every page of the site and every file that lists pages. */
function searchedPlaces(): string[] {
  return [
    ...siteStartPaths(),
    `${basePath}/download/`,
    `${basePath}/sitemap.xml`,
    `${basePath}/agents.md`,
  ];
}

/** The places that link a reference page while the site has it. */
export function placesThatCanLink(): string[] {
  return searchedPlaces().filter((place) => place !== fullDocsPath);
}

/**
 * A link to the page at `path`, however a place writes one: an `href` in HTML or in the data of the
 * page, in Markdown, or the whole address. Words such as `/api/` in the changelog are no link.
 */
export function linkTo(path: string): RegExp {
  return new RegExp(String.raw`(?:href\\*"?[=:]\\*"|\(|${siteOrigin})${basePath}${path}["\\)<>]`);
}

/** The places that link the page at `path`. */
export async function placesThatLink(request: APIRequestContext, path: string): Promise<string[]> {
  const linkedAddress = linkTo(path);
  const places: string[] = [];
  for (const place of searchedPlaces()) {
    const text = await (await request.get(place)).text();
    if (linkedAddress.test(text)) {
      places.push(place);
    }
  }
  return places;
}
