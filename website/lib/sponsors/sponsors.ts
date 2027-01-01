// Who sponsors DBTableSketch, in the order they began, as the website's /sponsor/ page names them
// (D43). README.md names the same ones by hand; sponsors.test.ts holds the two together. Only
// sponsors who want to be named are here, for as long as they sponsor.
export type Sponsor = {
  /** A person's name, or a company's or brand's. */
  name: string;
  /** Where the name leads, an https address. */
  url: string;
  /** A logo in `website/public/sponsors/`, by file name; the name stands alone without one. */
  logoFileName?: string;
};

export const sponsors: readonly Sponsor[] = [];
