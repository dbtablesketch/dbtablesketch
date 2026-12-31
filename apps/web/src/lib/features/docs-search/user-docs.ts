// The user docs as one file (NV-12.1): what `scripts/user-docs-file.ts` makes of `docs/wiki/` and
// `user-docs-file.ts` reads in the app.

export type UserDocsSection = {
  /** Null for the text before the page's first heading. */
  heading: string | null;
  /** The heading's id on the page, null without a heading. */
  slug: string | null;
  /** What a reader sees: paragraphs, table rows and lines of code, each on a line of its own. */
  text: string;
};

export type UserDocsPage = {
  /** The page's address below the site's (`siteAddress`), such as `docs/editor/canvas/`. */
  address: string;
  title: string;
  description: string;
  sections: UserDocsSection[];
};

/** The pages are in the order of the docs' sidebar. */
export type UserDocs = { pages: UserDocsPage[] };
