// The running version and release channel (08-releases.md, In-app version) and the app's mode
// (app-mode.ts), filled in by the build from the workspace version, PUBLIC_APP_CHANNEL and
// PUBLIC_APP_MODE, and the commit and release tag the build was made from (source-code-link.ts).
import type { AppMode } from "./app-mode";
import {
  publishedSiteAddress,
  siteAddressFor,
  staticAppAddressFor,
  type SiteAddressBuild,
} from "./site-address.ts";
import { repositoryUrl, sourceCodeLinkFor } from "./source-code-link.ts";
import { appBasePath } from "./storage/app-base-path.ts";

export const appVersion: string = __APP_VERSION__;
export const appChannel: string = __APP_CHANNEL__;
export const appMode: AppMode = __APP_MODE__;
/** The full commit hash the build was made from, empty when unknown. */
export const appCommit: string = __APP_COMMIT__;
/** The release tag on the build's commit (`v<version>`), empty for any other build. */
export const appReleaseTag: string = __APP_RELEASE_TAG__;
/** True in the build the `dbtablesketch` binary serves, false in the static build. */
export const isServerMode: boolean = appMode === "server";
/** The source of the running version (SV-09.1). */
export const sourceCodeUrl = sourceCodeLinkFor({
  version: appVersion,
  channel: appChannel,
  commit: appCommit,
  releaseTag: appReleaseTag,
});
const siteAddressBuild: SiteAddressBuild = {
  version: appVersion,
  channel: appChannel,
  mode: appMode,
  basePath: appBasePath,
  // The build reads some modules outside a browser, where there is no page.
  origin: typeof location === "undefined" ? "" : location.origin,
};
/** The website's version that this app belongs to, with a slash at the end (WS-04.3). */
export const siteAddress = siteAddressFor(siteAddressBuild);
/** The static app of this version, which a diagram's HTML file opens (EX-14.3). */
export const staticAppAddress = staticAppAddressFor(siteAddressBuild);
export const docsUrl = `${siteAddress}docs/`;
/** What each release brought, on the website. */
export const changelogUrl = `${siteAddress}changelog/`;
/** The form for a bug and the place for questions, where people get an answer. */
export const bugReportUrl = `${repositoryUrl}/issues/new?template=bug_report.yml`;
/** Always there, also for a version that is out for long: what it says changes on the site (D43). */
export const sponsorUrl = `${publishedSiteAddress}sponsor/`;
export const questionsUrl = `${repositoryUrl}/discussions/categories/q-a`;
