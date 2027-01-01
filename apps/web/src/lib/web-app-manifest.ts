// The web app manifest of the static build (PG-18.1, D33): with it a browser can install the app.
// A server's app has none, so nothing of it is in `static/`: vite.config.ts writes the manifest,
// its icons and the page's link to it once the static build is written.
import { isBetaSiteApp } from "./storage/storage-names.ts";

/** The manifest's file and the folder of its icons, both at the root of the build. */
export const webAppManifestFile = "manifest.webmanifest";
export const webAppIconsFolder = "web-app-icons";

/** The icons `scripts/draw-web-app-icons.ts` draws: a maskable one may be cut to any shape. */
export const webAppIcons = [
  { fileName: "icon-192.png", pixels: 192, purpose: "any" },
  { fileName: "icon-512.png", pixels: 512, purpose: "any" },
  { fileName: "icon-maskable-512.png", pixels: 512, purpose: "maskable" },
] as const;

const placeInPage = '<meta charset="utf-8" />';

/** The manifest of the app at this base path; the beta's app is one of its own, with its own name. */
export function webAppManifest(basePath: string) {
  const appRoot = `${basePath}/`;
  const appName = isBetaSiteApp(basePath) ? "DBTableSketch Beta" : "DBTableSketch";
  return {
    id: appRoot,
    start_url: appRoot,
    scope: appRoot,
    name: appName,
    short_name: appName,
    description: "Design your database on a canvas or in code.",
    display: "standalone",
    // The design tokens --card, which the top bar has, and --background (packages/ui theme.css).
    theme_color: "#ffffff",
    background_color: "#f6f8fc",
    icons: webAppIcons.map(({ fileName, pixels, purpose }) => ({
      src: `${appRoot}${webAppIconsFolder}/${fileName}`,
      sizes: `${pixels}x${pixels}`,
      type: "image/png",
      purpose,
    })),
  };
}

/** The page of the app at this base path with the link to its manifest in its head. */
export function withManifestLink(pageHtml: string, basePath: string): string {
  if (!pageHtml.includes(placeInPage)) {
    throw new Error(`The page has no ${placeInPage} for the manifest's link to follow`);
  }
  return pageHtml.replace(
    placeInPage,
    () => `${placeInPage}\n    <link rel="manifest" href="${basePath}/${webAppManifestFile}" />`,
  );
}
