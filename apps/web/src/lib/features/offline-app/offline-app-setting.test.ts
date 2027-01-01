import { expect, test } from "vitest";

import { hasOfflineAppFromBuildSetting } from "./offline-app-setting.ts";

test("PG-18.8 a build has the worker unless PUBLIC_OFFLINE_APP is false", () => {
  for (const buildSetting of [undefined, "", "true"]) {
    expect(hasOfflineAppFromBuildSetting(buildSetting)).toBe(true);
  }
  expect(hasOfflineAppFromBuildSetting("false")).toBe(false);
});

test("PG-18.8 a typo in PUBLIC_OFFLINE_APP stops the build", () => {
  for (const buildSetting of ["False", "0", "no"]) {
    expect(() => hasOfflineAppFromBuildSetting(buildSetting)).toThrow("PUBLIC_OFFLINE_APP");
  }
});
