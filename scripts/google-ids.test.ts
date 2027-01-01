import { expect, test } from "bun:test";

import { googleIdsEnvironment, googleIdsFromEnvironment } from "./google-ids";

test("WS-11.1 both IDs reach a build under the names it reads", () => {
  const googleIds = googleIdsFromEnvironment({
    GOOGLE_TAG_MANAGER_ID: "GTM-FIXTURE",
    GOOGLE_ANALYTICS_ID: "G-FIXTURE",
  });
  expect(googleIdsEnvironment("NEXT_PUBLIC_", googleIds)).toEqual({
    NEXT_PUBLIC_GOOGLE_TAG_MANAGER_ID: "GTM-FIXTURE",
    NEXT_PUBLIC_GOOGLE_ANALYTICS_ID: "G-FIXTURE",
  });
  expect(googleIdsEnvironment("PUBLIC_", googleIds)).toEqual({
    PUBLIC_GOOGLE_TAG_MANAGER_ID: "GTM-FIXTURE",
    PUBLIC_GOOGLE_ANALYTICS_ID: "G-FIXTURE",
  });
});

test("WS-11.1 one ID alone, or one that is not set yet, counts as none", () => {
  for (const environment of [
    {},
    { GOOGLE_TAG_MANAGER_ID: "", GOOGLE_ANALYTICS_ID: "" },
    { GOOGLE_TAG_MANAGER_ID: "not-set", GOOGLE_ANALYTICS_ID: "not-set" },
    { GOOGLE_TAG_MANAGER_ID: "GTM-FIXTURE", GOOGLE_ANALYTICS_ID: "not-set" },
    { GOOGLE_ANALYTICS_ID: "G-FIXTURE" },
  ]) {
    const googleIds = googleIdsFromEnvironment(environment);
    expect(googleIds).toBeNull();
    expect(googleIdsEnvironment("PUBLIC_", googleIds)).toEqual({});
  }
});
