import { expect, test } from "vitest";

import { appFilesCacheName, isAppFilesCache } from "./offline-app-names.ts";

const stableBasePath = "/dbtablesketch/app";

test("PG-18.3 a cache's name has the app's path and its version", () => {
  const cacheName = appFilesCacheName(stableBasePath, "v1.0.0-abc");
  expect(cacheName).toBe("dbtablesketch-app-files /dbtablesketch/app/ v1.0.0-abc");
  expect(isAppFilesCache(stableBasePath, cacheName)).toBe(true);
});

test("PG-18.3 no other app's cache on the origin is taken for one of this app", () => {
  for (const otherBasePath of [
    "",
    "/dbtablesketch",
    "/dbtablesketch/app2",
    "/dbtablesketch/app/more",
    "/dbtablesketch/next/app",
    "/dbtablesketch/v1.0/app",
  ]) {
    const otherName = appFilesCacheName(otherBasePath, "v1.0.0");
    expect(isAppFilesCache(stableBasePath, otherName), otherName).toBe(false);
    expect(isAppFilesCache(otherBasePath, appFilesCacheName(stableBasePath, "v1.0.0"))).toBe(false);
  }
  for (const otherName of ["", "workbox-precache", "dbtablesketch-app-files", stableBasePath]) {
    expect(isAppFilesCache(stableBasePath, otherName), otherName).toBe(false);
  }
});
