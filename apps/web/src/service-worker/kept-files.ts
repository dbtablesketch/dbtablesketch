// The files of one version of the app in the browser's cache (PG-18.3): how they get there, all or
// none, and which requests they answer. It gets the browser's parts from outside, so tests bring
// their own.
import { pageFile } from "#lib/features/offline-app/files-of-build.ts";
import { appFilesCacheName, isAppFilesCache } from "#lib/features/offline-app/offline-app-names.ts";

/** Below this folder every file has a hash in its name, so a name never gets another content. */
const hashedFilesFolder = "_app/immutable/";

/** How many files are fetched at the same time, so the page's own requests are not held up. */
const fetchesAtOnce = 6;

export type KeptFilesSetup = {
  /** Without a slash at its end; empty for an app at the root. */
  basePath: string;
  version: string;
  /** Every file of the build but the worker, relative to the app's root. */
  filePaths: readonly string[];
  caches: Pick<CacheStorage, "has" | "open" | "delete" | "keys" | "match">;
  fetchFile: (address: string, options?: RequestInit) => Promise<Response>;
};

/** The part of a request that decides who answers it. */
export type AskedRequest = Pick<Request, "method" | "mode" | "url">;

/** A path of the app as the browser writes it in an address. */
function addressPath(path: string): string {
  return new URL(path, "http://localhost").pathname;
}

export class KeptFiles {
  readonly #setup: KeptFilesSetup;
  readonly #cacheName: string;
  /** The page is kept under the app's address: `index.html` could be answered with a redirect. */
  readonly #pagePath: string;
  readonly #hashedFilesPath: string;
  readonly #otherPaths: Set<string>;

  constructor(setup: KeptFilesSetup) {
    this.#setup = setup;
    this.#cacheName = appFilesCacheName(setup.basePath, setup.version);
    this.#pagePath = addressPath(`${setup.basePath}/`);
    this.#hashedFilesPath = `${this.#pagePath}${hashedFilesFolder}`;
    this.#otherPaths = new Set(
      setup.filePaths
        .filter((filePath) => filePath !== pageFile)
        .map((filePath) => addressPath(`${setup.basePath}/${filePath}`)),
    );
  }

  /**
   * Puts every file of the version in its cache. When one cannot be had, nothing of it stays and
   * this rejects, so the browser drops the new worker and tries again later.
   */
  async keepAll(): Promise<void> {
    const { caches } = this.#setup;
    // A cache that is there already may belong to a worker that runs: it is filled, never deleted.
    const wasThere = await caches.has(this.#cacheName);
    const cache = await caches.open(this.#cacheName);
    try {
      const page = await this.#fetchWhole(this.#pagePath);
      this.#checkPage(await page.clone().text());
      const waitingPaths = [...this.#otherPaths];
      const keepWaiting = async () => {
        for (let path = waitingPaths.pop(); path !== undefined; path = waitingPaths.pop()) {
          try {
            await this.#keep(cache, path);
          } catch (error) {
            waitingPaths.length = 0;
            throw error;
          }
        }
      };
      await Promise.all(Array.from({ length: fetchesAtOnce }, keepWaiting));
      await cache.put(this.#pagePath, page);
    } catch (error) {
      if (!wasThere) {
        await caches.delete(this.#cacheName);
      }
      throw error;
    }
  }

  /** The answer to a request of a page, or null for one that is none of the worker's business. */
  answerTo(request: AskedRequest, ownOrigin: string): Promise<Response | undefined> | null {
    const { origin, pathname } = new URL(request.url);
    if (request.method !== "GET" || origin !== ownOrigin || !pathname.startsWith(this.#pagePath)) {
      return null;
    }
    if (pathname.startsWith(this.#hashedFilesPath)) {
      return this.#keptCopy(pathname);
    }
    if (this.#otherPaths.has(pathname)) {
      return this.#copyOfThisVersion(pathname);
    }
    return request.mode === "navigate" ? this.#copyOfThisVersion(this.#pagePath) : null;
  }

  async #keep(cache: Cache, path: string): Promise<void> {
    const keptCopy = path.startsWith(this.#hashedFilesPath)
      ? await this.#keptCopy(path)
      : undefined;
    await cache.put(path, keptCopy ?? (await this.#fetchWhole(path)));
  }

  /**
   * A file from the network. One with a hash may come from the browser's own cache, which the page
   * has just filled; any other is asked for again, since a deploy changes it under the same name.
   */
  async #fetchWhole(path: string): Promise<Response> {
    const isHashed = path.startsWith(this.#hashedFilesPath);
    const response = await this.#setup.fetchFile(path, isHashed ? {} : { cache: "no-cache" });
    // The browser takes no redirected answer for a page's address.
    if (!response.ok || response.redirected) {
      throw new Error(`${path} was answered with ${response.status}`);
    }
    return response;
  }

  /**
   * For some minutes after a deploy a site may serve the page of one version beside the worker of
   * another. Kept, that would be a mix for good, so the page may name only files of this build.
   */
  #checkPage(pageHtml: string): void {
    const namedPaths = pageHtml.match(/[^"'\s(=]*\/_app\/immutable\/[^"'\s)?#]+\.\w+/g) ?? [];
    if (namedPaths.length === 0) {
      throw new Error("The page names no file of the app");
    }
    const strangePath = namedPaths.find((path) => !this.#otherPaths.has(addressPath(path)));
    if (strangePath !== undefined) {
      throw new Error(`The page is another version's: this build has no ${strangePath}`);
    }
  }

  #copyOfThisVersion(path: string): Promise<Response | undefined> {
    return this.#copyIn(this.#cacheName, path);
  }

  /** A file with a hash, from this version's cache or from that of another one of this app. */
  async #keptCopy(path: string): Promise<Response | undefined> {
    const ownCopy = await this.#copyOfThisVersion(path);
    if (ownCopy !== undefined) {
      return ownCopy;
    }
    for (const cacheName of await this.#setup.caches.keys()) {
      if (isAppFilesCache(this.#setup.basePath, cacheName)) {
        const copy = await this.#copyIn(cacheName, path);
        if (copy !== undefined) {
          return copy;
        }
      }
    }
    return undefined;
  }

  /** Not by `open`, which would make a cache anew that was deleted a moment ago. */
  #copyIn(cacheName: string, path: string): Promise<Response | undefined> {
    return this.#setup.caches.match(path, { cacheName, ignoreVary: true });
  }
}
