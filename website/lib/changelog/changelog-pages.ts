// How the changelog is cut up, so the page stays small however many releases there are: it holds
// the newest releases, and the older ones are files of a few each that the browser loads on demand.
// Pure logic, used by the build and by the browser.

/** How many of the newest releases the page itself holds. */
export const newestReleaseCount = 2;

/** How many releases one file of older ones holds. */
export const olderPageSize = 3;

/** How many files the older releases take. */
export function olderPageCount(releaseCount: number): number {
  return Math.max(0, Math.ceil((releaseCount - newestReleaseCount) / olderPageSize));
}

/** The releases of one file, counted from 1, newest first. */
export function olderPageReleases<Release>(releases: readonly Release[], page: number): Release[] {
  const start = newestReleaseCount + (page - 1) * olderPageSize;
  return releases.slice(start, start + olderPageSize);
}

/** `1.json`: the file's name under `/changelog/older/`. */
export function olderPageFileName(page: number): string {
  return `${page}.json`;
}
