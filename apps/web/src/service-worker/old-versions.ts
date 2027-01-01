// Deletes the files of versions that no open page runs any more (PG-18.5, D4 of the offline-app
// plan). Every page holds a shared lock with its version's name for as long as it lives. A worker
// is stopped and started at any time and forgets what it knew, so it asks the browser each time.
// Which page holds which lock it cannot ask: a lock's `clientId` should be the page's id, but Chromium
// gives it one of its own (content/browser/locks/lock_manager.h). So the locks are counted.
import { appFilesCacheName, isAppFilesCache } from "#lib/features/offline-app/offline-app-names.ts";

/** An open page of the origin, as the browser lists it. */
export type OpenPage = { url: string };

export type OldVersionsSetup = {
  /** Without a slash at its end; empty for an app at the root. */
  basePath: string;
  /** The version of the worker that asks. */
  version: string;
  caches: Pick<CacheStorage, "keys" | "delete">;
  locks: Pick<LockManager, "query" | "request">;
  /** Every open page of the origin, those that the worker does not control too. */
  readOpenPages: () => Promise<readonly OpenPage[]>;
  /**
   * False while a newer version is loaded or waits, whose cache nobody holds either, and for a
   * worker that was replaced meanwhile.
   */
  isNewestVersion: () => boolean;
};

export async function deleteOldVersions(setup: OldVersionsSetup): Promise<void> {
  const { basePath, version, caches, locks, readOpenPages, isNewestVersion } = setup;
  const ownCacheName = appFilesCacheName(basePath, version);
  const otherCacheNames = (await caches.keys()).filter(
    (cacheName) => cacheName !== ownCacheName && isAppFilesCache(basePath, cacheName),
  );
  if (otherCacheNames.length === 0) {
    return;
  }
  const openPages = (await readOpenPages()).filter(({ url }) =>
    new URL(url).pathname.startsWith(`${basePath}/`),
  );
  const { held = [] } = await locks.query();
  const appLocks = held.filter(({ name }) => name !== undefined && isAppFilesCache(basePath, name));
  // A page that was loaded a moment ago has not said yet which version it runs: the next one asks.
  // The pages were listed first, so one that closes meanwhile takes a lock away and adds none. A new
  // version's worker holds a lock too while it loads, which is no page's.
  if (!isNewestVersion() || appLocks.length < openPages.length) {
    return;
  }
  for (const cacheName of otherCacheNames) {
    // Only when nobody holds it, and nobody can take it meanwhile.
    await locks.request(cacheName, { mode: "exclusive", ifAvailable: true }, async (lock) => {
      if (lock !== null && isNewestVersion()) {
        await caches.delete(cacheName);
      }
    });
  }
}
