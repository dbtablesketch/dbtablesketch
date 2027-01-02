// The token of a browser's origin trial in the built page (decision D35, The trial): with it the
// browser gives everybody at one address a feature that is not released yet, here the tools for an
// agent (MC-08). PUBLIC_ORIGIN_TRIAL_TOKEN names it for the build; without one the page stays as it
// is. vite.config.ts calls this once the page is written.

const placeInPage = '<meta charset="utf-8" />';

/** The page with the token in its head, before every script. */
export function withOriginTrialToken(pageHtml: string, token: string): string {
  if (token === "") {
    return pageHtml;
  }
  if (!/^[A-Za-z0-9+/]+=*$/.test(token)) {
    throw new Error(
      "PUBLIC_ORIGIN_TRIAL_TOKEN is no token: it has letters, digits, +, / and = only",
    );
  }
  if (!pageHtml.includes(placeInPage)) {
    throw new Error(`The page has no ${placeInPage} for the origin trial's token to follow`);
  }
  return pageHtml.replace(
    placeInPage,
    () => `${placeInPage}\n    <meta http-equiv="origin-trial" content="${token}" />`,
  );
}
