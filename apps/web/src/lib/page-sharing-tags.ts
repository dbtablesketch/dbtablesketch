// What a chat or a social network shows for a shared link to the app on the website: a title, a
// text and a picture. GitHub Pages serves one page for every address of the app, so the tags name
// the app and never a diagram. A server's app has none of these, since its public links bring tags
// of their own. vite.config.ts calls this once the page is written.

const placeInPage = '<meta charset="utf-8" />';

/** The website's domain, as `siteOrigin` in website/lib/site-address.ts has it (a test compares). */
export const websiteOrigin = "https://dbtablesketch.com";

const sharingTitle = "DBTableSketch: draw your database as an ER diagram";
const sharingDescription =
  "Draw tables on a canvas or write them in DBML. Import SQL dumps, export SQL and migrations. Free, open source, no account needed.";
const pictureDescription = "DBTableSketch: design your database on a canvas or in code";

/**
 * The page of the app at this base path, with the tags in its head when the app is a part of the
 * website (`/app`, `/next/app`). It has no plain description, since the tools pages write one of
 * their own while they run (tools-page-frame.svelte), and a page may have one alone.
 */
export function withSharingTags(pageHtml: string, basePath: string): string {
  if (!basePath.endsWith("/app")) {
    return pageHtml;
  }
  if (!pageHtml.includes(placeInPage)) {
    throw new Error(`The page has no ${placeInPage} for the tags of shared links to follow`);
  }
  const appAddress = `${websiteOrigin}${basePath}/`;
  const siteAddress = `${websiteOrigin}${basePath.slice(0, -"/app".length)}`;
  const tags = [
    `<link rel="canonical" href="${appAddress}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="DBTableSketch" />',
    `<meta property="og:title" content="${sharingTitle}" />`,
    `<meta property="og:description" content="${sharingDescription}" />`,
    `<meta property="og:url" content="${appAddress}" />`,
    `<meta property="og:image" content="${siteAddress}/social-preview.png" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${pictureDescription}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
  ];
  return pageHtml.replace(placeInPage, () => [placeInPage, ...tags].join("\n    "));
}
