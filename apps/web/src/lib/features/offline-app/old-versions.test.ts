// The service worker's cleaning (src/service-worker/old-versions.ts). The test is here because the
// worker's folder has the types of a worker, not those of Vitest.
import { expect, test } from "vitest";

import {
  deleteOldVersions,
  type OldVersionsSetup,
  type OpenPage,
} from "../../../service-worker/old-versions.ts";
import { appFilesCacheName } from "./offline-app-names.ts";

const basePath = "/dbtablesketch/app";
const cacheOf = (version: string) => appFilesCacheName(basePath, version);
const pageAt = (path = `${basePath}/`): OpenPage => ({ url: `https://example.com${path}` });

/**
 * Runs the worker of the version "new"; `locks` has the version of each page that said which one it
 * runs. As in Chromium a lock does not say whose it is: its `clientId` is no page's id.
 */
async function cachesAfter({
  cacheNames = [cacheOf("old"), cacheOf("new")],
  openPages = [],
  locks = [],
  isNewestVersion = () => true,
}: {
  cacheNames?: string[];
  openPages?: OpenPage[];
  locks?: string[];
  isNewestVersion?: () => boolean;
}): Promise<string[]> {
  const names = new Set(cacheNames);
  const held = locks.map((name, index) => ({ clientId: `lock-client-${index}`, name }));
  const lockManager = {
    query: async () => ({ held, pending: [] }),
    request: async (
      name: string,
      _options: LockOptions,
      callback: (lock: { name: string } | null) => unknown,
    ) => callback(held.some((lock) => lock.name === name) ? null : { name }),
  };
  await deleteOldVersions({
    basePath,
    version: "new",
    caches: {
      keys: async () => [...names],
      delete: async (cacheName) => names.delete(cacheName),
    },
    locks: lockManager as unknown as OldVersionsSetup["locks"],
    readOpenPages: async () => openPages,
    isNewestVersion,
  });
  return [...names];
}

test("PG-18.5 a version that no open page runs goes, and the worker's own stays", async () => {
  expect(await cachesAfter({})).toEqual([cacheOf("new")]);
  expect(await cachesAfter({ openPages: [pageAt()], locks: [cacheOf("new")] })).toEqual([
    cacheOf("new"),
  ]);
});

test("PG-18.5 a version stays for as long as one page runs it, and only that one", async () => {
  expect(
    await cachesAfter({
      cacheNames: [cacheOf("older"), cacheOf("old"), cacheOf("new")],
      openPages: [pageAt(), pageAt()],
      locks: [cacheOf("old"), cacheOf("new")],
    }),
  ).toEqual([cacheOf("old"), cacheOf("new")]);
});

test("PG-18.5 nothing goes while a page has not said which version it runs", async () => {
  const both = [cacheOf("old"), cacheOf("new")];
  const openPages = [pageAt(), pageAt(`${basePath}/d/shop`)];
  expect(await cachesAfter({ openPages, locks: [cacheOf("new")] })).toEqual(both);
  // Nor does the lock of the beta, which is on the same origin, count for it.
  const betaLock = appFilesCacheName("/dbtablesketch/next/app", "new");
  expect(await cachesAfter({ openPages, locks: [cacheOf("new"), betaLock] })).toEqual(both);
});

test("PG-18.5 a page that is none of the app's holds nothing up", async () => {
  const openPages = [pageAt("/dbtablesketch/docs/"), pageAt("/dbtablesketch/next/app/")];
  expect(await cachesAfter({ openPages })).toEqual([cacheOf("new")]);
});

test("PG-18.3 no cache of another page or of the beta beside the app is deleted", async () => {
  const others = ["someone-else", appFilesCacheName("/dbtablesketch/next/app", "old")];
  expect(await cachesAfter({ cacheNames: [...others, cacheOf("old"), cacheOf("new")] })).toEqual([
    ...others,
    cacheOf("new"),
  ]);
});

test("PG-18.4 a version that is loaded or waits is never taken for an old one", async () => {
  const both = [cacheOf("newer"), cacheOf("new")];
  expect(await cachesAfter({ cacheNames: both, isNewestVersion: () => false })).toEqual(both);
});
