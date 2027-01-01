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

/** A diagram's file, for the system (PG-18.7): a type of our own, since `.json` belongs to everybody. */
const diagramFileTypes = { "application/vnd.dbtablesketch+json": [".dbts.json"] };

/**
 * Keeps the browser's offer to install the app for Help > Install app (install-app.svelte.ts), since
 * it can come before the app's code runs and comes once. Without `preventDefault` a phone would show
 * a bar of its own, and the app asks nobody by itself (PG-18.6).
 */
export const keepInstallOfferScript = `
      window.addEventListener("beforeinstallprompt", function (event) {
        event.preventDefault();
        window.keptInstallOffer = event;
      });
      window.addEventListener("appinstalled", function () {
        window.keptInstallOffer = null;
      });
    `;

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
    // Each file gets a window of its own (launched-files.ts).
    file_handlers: [{ action: appRoot, accept: diagramFileTypes, launch_type: "multiple-clients" }],
  };
}

/**
 * The page of the app at this base path with the link to its manifest in its head, and the script that
 * keeps the browser's offer to install it.
 */
export function withManifestLink(pageHtml: string, basePath: string): string {
  if (!pageHtml.includes(placeInPage)) {
    throw new Error(`The page has no ${placeInPage} for the manifest's link to follow`);
  }
  return pageHtml.replace(
    placeInPage,
    () =>
      `${placeInPage}\n    <link rel="manifest" href="${basePath}/${webAppManifestFile}" />\n    <script>${keepInstallOfferScript}</script>`,
  );
}
