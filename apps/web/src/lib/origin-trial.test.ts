// The build setting PUBLIC_ORIGIN_TRIAL_TOKEN (decision D35, The trial).
import { readFileSync } from "node:fs";

import { expect, test } from "vitest";

import { withOriginTrialToken } from "./origin-trial.ts";

const page = readFileSync(new URL("../app.html", import.meta.url), "utf8");

test("MC-08.6 without a token the page stays as it is", () => {
  expect(withOriginTrialToken(page, "")).toBe(page);
});

test("MC-08.1 a token is in the page's head before every script", () => {
  const withToken = withOriginTrialToken(page, "A1b2+/==");
  const tag = '<meta http-equiv="origin-trial" content="A1b2+/==" />';
  expect(withToken.split(tag)).toHaveLength(2);
  expect(withToken.indexOf(tag)).toBeGreaterThan(withToken.indexOf("<head>"));
  expect(withToken.indexOf(tag)).toBeLessThan(withToken.indexOf("<script"));
});

test("what is no token, or a page without its place, stops the build", () => {
  expect(() => withOriginTrialToken(page, 'A1"><script>')).toThrow("PUBLIC_ORIGIN_TRIAL_TOKEN");
  expect(() => withOriginTrialToken("<html></html>", "A1b2")).toThrow("origin trial");
});
