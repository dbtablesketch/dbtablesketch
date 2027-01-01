// The build setting PUBLIC_OFFLINE_APP (PG-18.8): "false" takes a broken service worker back. Every
// static build but that one has the worker (vite.config.ts; 08-releases.md says when to use it).

/**
 * Whether the static app has its service worker. Any other value throws: the setting is for an
 * emergency, where a typo would publish the broken worker once more.
 */
export function hasOfflineAppFromBuildSetting(buildSetting: string | undefined): boolean {
  if (buildSetting === undefined || buildSetting === "" || buildSetting === "true") {
    return true;
  }
  if (buildSetting === "false") {
    return false;
  }
  throw new Error(
    `PUBLIC_OFFLINE_APP is "${buildSetting}": set it to "false" for a build that removes the service worker, or leave it unset`,
  );
}
