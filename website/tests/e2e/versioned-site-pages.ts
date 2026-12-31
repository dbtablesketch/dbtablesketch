// Shared by the tests of the site with a stable release and the beta (WS-04, versioned-*.spec.ts).
import { basePath } from "../../playwright.config";
import { betaVersion, stableVersion } from "../../scripts/fixtures/versioned-site";

export const betaBasePath = `${basePath}/next`;

export const siteVersions = [
  { siteBasePath: basePath, version: stableVersion, channel: "stable" },
  { siteBasePath: betaBasePath, version: betaVersion, channel: "beta" },
] as const;
