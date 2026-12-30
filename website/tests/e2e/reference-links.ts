// Which places of a built site link a reference page (WS-08.3), shared by the builds with neither
// file, one and both.
import type { APIRequestContext } from "@playwright/test";

import { basePath } from "../../playwright.config";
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

/** The places whose text has the address of the page at `path`, however the place writes a link. */
export async function placesThatLink(request: APIRequestContext, path: string): Promise<string[]> {
  const linkedAddress = new RegExp(`${basePath}${path}["\\\\)<>]`);
  const places: string[] = [];
  for (const place of searchedPlaces()) {
    const text = await (await request.get(place)).text();
    if (linkedAddress.test(text)) {
      places.push(place);
    }
  }
  return places;
}
