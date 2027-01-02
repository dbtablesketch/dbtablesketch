import { expect, test } from "vitest";

import { googleIdsOfBuild } from "./usage-analytics-setting.ts";

const googleIds = { containerId: "GTM-FIXTURE", measurementId: "G-FIXTURE" };

test("WS-11.1 only a static build with both IDs has the usage analytics", () => {
  expect(googleIdsOfBuild({ command: "build", appMode: "static", googleIds })).toEqual(googleIds);
  expect(googleIdsOfBuild({ command: "build", appMode: "static", googleIds: null })).toBeNull();
});

test("WS-11.1 a server's build and the dev server have none, even with the IDs set", () => {
  expect(googleIdsOfBuild({ command: "build", appMode: "server", googleIds })).toBeNull();
  expect(googleIdsOfBuild({ command: "serve", appMode: "static", googleIds })).toBeNull();
});
