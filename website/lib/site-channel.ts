// Which of the site's two versions this build is (WS-04.1, scripts/build-pages-site.ts). Read when
// the site is built, on the server side only.

/** The stable release at the root, or `develop` under /next/. */
export type SiteChannel = "stable" | "beta";

/** The version that `SITE_CHANNEL` names, or null while the site has one version alone. */
export function siteChannel(): SiteChannel | null {
  const channel = process.env.SITE_CHANNEL ?? "";
  if (channel === "") {
    return null;
  }
  if (channel !== "stable" && channel !== "beta") {
    throw new Error(`SITE_CHANNEL must be "stable" or "beta": ${channel}`);
  }
  return channel;
}

/** The docs pages the site's other version has (`/docs/getting-started/`), from the build. */
export function otherDocsPages(): string[] {
  return (process.env.SITE_OTHER_DOCS_PAGES ?? "").split(" ").filter(Boolean);
}
