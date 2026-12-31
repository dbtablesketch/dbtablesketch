// What the fixture site with two versions has (versioned-repository.ts), apart from how it is made,
// since its tests run on Node.

/** The release at the root and the newest beta, as in `releases/stable-with-newer-beta.json`. */
export const stableVersion = "0.1.0";
export const betaVersion = "0.2.0-beta.1";

/** What only `develop` has (WS-04.2): a template of the app and a page of the docs. */
export const betaOnlyTemplate = { id: "beta-only", name: "Beta only template" };
export const betaOnlyDocsPage = {
  name: "beta-only",
  title: "Beta only page",
  text: "The word quillfeather is on no other page.",
};
