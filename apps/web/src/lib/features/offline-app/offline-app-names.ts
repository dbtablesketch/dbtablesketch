// The name of the cache that holds one version's files (PG-18.3, D33), which is also the name of the
// lock each open page of that version holds. Caches and locks belong to the origin, which the stable
// app, the beta and other pages share, so the app's own path is in the name.
import { storageName } from "#lib/storage/storage-names.ts";

/** How every name of the app at this base path begins; the slash and the space end the path. */
function namesStart(basePath: string): string {
  return `${storageName("dbtablesketch-app-files")} ${basePath}/ `;
}

/** The cache, and the lock, of one version of the app at this base path. */
export function appFilesCacheName(basePath: string, version: string): string {
  return `${namesStart(basePath)}${version}`;
}

/** Whether a cache is one of the app at this base path, whatever its version. */
export function isAppFilesCache(basePath: string, cacheName: string): boolean {
  return cacheName.startsWith(namesStart(basePath));
}
