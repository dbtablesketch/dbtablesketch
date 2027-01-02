// The names under which the app keeps something in the browser (WS-04.2, D3 of the
// stable-and-beta-site plan): databases, keys of local and session storage, locks, channels and the
// folder windows' ids. The stable app at /app/ and the beta at /next/app/ are on one origin, which
// shares all of them, so the beta has names of its own and neither touches what the other keeps.
import { appBasePath } from "./app-base-path.ts";

/** Whether the app at this base path is the one of the beta's site. */
export function isBetaSiteApp(basePath: string): boolean {
  return basePath.endsWith("/next/app");
}

/**
 * The name in the app at this base path. "next-" in front and not a dot or a colon: a folder
 * window's id may have only letters, digits, "-" and "_", and 32 of them.
 */
export function storageNameAt(basePath: string, name: string): string {
  return isBetaSiteApp(basePath) ? `next-${name}` : name;
}

/** The name in this app. Every name goes through it (`bun run lint` finds one that does not). */
export function storageName(name: string): string {
  return storageNameAt(appBasePath, name);
}
