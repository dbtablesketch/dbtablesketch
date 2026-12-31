// The website that belongs to the running app (WS-04.3): once there is a stable release the site has
// two versions, that release at the root and the beta under /next/ (07-site.md, Versioned builds).
import type { AppMode } from "./app-mode";

/** The published website, for an app that is not on a site of its own. */
const publishedSiteAddress = "https://shibbir.me/dbtablesketch/";

/** Where the site keeps its app (scripts/build-pages-site.ts). */
const appFolder = "/app";

/** The build values and the page's origin that the address comes from. */
export type SiteAddressBuild = {
  version: string;
  channel: string;
  mode: AppMode;
  /** Where the app is on its origin, without a slash at the end (`/dbtablesketch/next/app`). */
  basePath: string;
  /** The origin of the page the app runs in. */
  origin: string;
};

/** Whether the version is newer than 1.0.0, the first stable release, whose betas come before it. */
function isAfterFirstStableRelease(version: string): boolean {
  const [major = 0, minor = 0, patch = 0] = version.split("-", 1)[0]!.split(".").map(Number);
  return major > 1 || (major === 1 && (minor > 0 || patch > 0));
}

/**
 * The address of the site's version that the app belongs to, with a slash at the end. A static app
 * is a part of its site, so the site is the folder above it. A server, and a static app anywhere
 * else, has the published site: its root for a stable release and for every version up to 1.0.0,
 * and /next/ for the betas after it, since that address does not exist before (EX-14.3).
 */
export function siteAddressFor(build: SiteAddressBuild): string {
  if (build.mode === "static" && build.basePath.endsWith(appFolder)) {
    return `${build.origin}${build.basePath.slice(0, -appFolder.length)}/`;
  }
  const isBetaSite = build.channel !== "stable" && isAfterFirstStableRelease(build.version);
  return isBetaSite ? `${publishedSiteAddress}next/` : publishedSiteAddress;
}

/**
 * The address of the static app of the running app's own version, with a slash at the end, which a
 * diagram's HTML file opens (EX-14.3): a static app is that app itself, wherever it is, and a server
 * has the app of its site, since whoever gets the file may not reach the server (D33).
 */
export function staticAppAddressFor(build: SiteAddressBuild): string {
  return build.mode === "static"
    ? `${build.origin}${build.basePath}/`
    : `${siteAddressFor(build)}${appFolder.slice(1)}/`;
}
