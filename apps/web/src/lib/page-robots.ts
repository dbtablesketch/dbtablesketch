// The beta's app at /next/app/ stays out of search results, as every page of the beta's site does
// (WS-04.4): who searches for the app finds the stable one. GitHub Pages sends no header of ours, so
// the built page says it. vite.config.ts calls this once the page is written.
import { isBetaSiteApp } from "./storage/storage-names.ts";

const placeInPage = '<meta charset="utf-8" />';

/** The page of the app at this base path: with `noindex` in the beta's site, else as it is. */
export function withRobotsOfSite(pageHtml: string, basePath: string): string {
  if (!isBetaSiteApp(basePath)) {
    return pageHtml;
  }
  if (!pageHtml.includes(placeInPage)) {
    throw new Error(`The page has no ${placeInPage} for the robots element to follow`);
  }
  return pageHtml.replace(
    placeInPage,
    () => `${placeInPage}\n    <meta name="robots" content="noindex" />`,
  );
}
