// The service worker's files (src/service-worker/kept-files.ts). The test is here because the
// worker's folder has the types of a worker, not those of Vitest.
import { expect, test } from "vitest";

import { KeptFiles, type AskedRequest } from "../../../service-worker/kept-files.ts";
import { appFilesCacheName } from "./offline-app-names.ts";

const origin = "https://example.com";
const basePath = "/dbtablesketch/app";
const pageAddress = `${basePath}/`;
const entryFile = "_app/immutable/entry/start.a1.js";
const workerFile = "_app/immutable/workers/core-b2.js";
const filePaths = ["index.html", entryFile, workerFile, "favicon.svg"];
const page = `<script type="module">import("${basePath}/${entryFile}")</script>`;

/** The browser's caches, as far as the worker uses them: texts by address, by cache. */
class MemoryCaches {
  readonly textsByCache = new Map<string, Map<string, string>>();

  readonly has = async (cacheName: string) => this.textsByCache.has(cacheName);
  readonly keys = async () => [...this.textsByCache.keys()];
  readonly delete = async (cacheName: string) => this.textsByCache.delete(cacheName);

  readonly open = async (cacheName: string) => {
    const texts = this.textsByCache.get(cacheName) ?? new Map<string, string>();
    this.textsByCache.set(cacheName, texts);
    const put = async (address: string, response: Response) => {
      texts.set(address, await response.text());
    };
    return { put } as unknown as Cache;
  };

  readonly match = async (address: RequestInfo | URL, options?: MultiCacheQueryOptions) => {
    const text = this.textsByCache.get(options?.cacheName ?? "")?.get(String(address));
    return text === undefined ? undefined : new Response(text);
  };
}

/** A version of the app in these caches, on a site that answers with these texts. */
function versionOn(
  caches: MemoryCaches,
  { version = "one", texts = {} }: { version?: string; texts?: Record<string, string | null> } = {},
) {
  const answers: Record<string, string | null> = {
    [pageAddress]: page,
    [`${basePath}/${entryFile}`]: "entry",
    [`${basePath}/${workerFile}`]: "worker",
    [`${basePath}/favicon.svg`]: "icon",
    ...texts,
  };
  const fetched: { address: string; cacheMode: RequestCache | undefined }[] = [];
  const keptFiles = new KeptFiles({
    basePath,
    version,
    filePaths,
    caches,
    fetchFile: async (address, options) => {
      fetched.push({ address, cacheMode: options?.cache });
      const text = answers[address] ?? null;
      return new Response(text ?? "gone", { status: text === null ? 404 : 200 });
    },
  });
  return { keptFiles, fetched, cacheName: appFilesCacheName(basePath, version) };
}

const requestOf = (path: string, changes: Partial<AskedRequest> = {}): AskedRequest => ({
  method: "GET",
  mode: "no-cors",
  url: new URL(path, origin).href,
  ...changes,
});

test("PG-18.3 a version's cache has its page and every file, and no other cache is touched", async () => {
  const caches = new MemoryCaches();
  const otherNames = ["someone-else", appFilesCacheName("/dbtablesketch/next/app", "one")];
  for (const otherName of otherNames) {
    await (await caches.open(otherName)).put("/theirs", new Response("theirs"));
  }
  const { keptFiles, fetched, cacheName } = versionOn(caches);
  await keptFiles.keepAll();
  expect(Object.fromEntries(caches.textsByCache.get(cacheName)!)).toEqual({
    [pageAddress]: page,
    [`${basePath}/${entryFile}`]: "entry",
    [`${basePath}/${workerFile}`]: "worker",
    [`${basePath}/favicon.svg`]: "icon",
  });
  expect(await caches.keys()).toEqual([...otherNames, cacheName]);
  for (const otherName of otherNames) {
    expect([...caches.textsByCache.get(otherName)!]).toEqual([["/theirs", "theirs"]]);
  }
  // What keeps its name from one deploy to the next is asked for past the browser's own cache.
  const askedAgain = fetched.filter(({ cacheMode }) => cacheMode === "no-cache");
  expect(askedAgain.map(({ address }) => address).sort()).toEqual([
    pageAddress,
    `${basePath}/favicon.svg`,
  ]);
});

test("PG-18.3 a file with a hash that an older version has is copied from there", async () => {
  const caches = new MemoryCaches();
  await versionOn(caches).keptFiles.keepAll();
  const newer = versionOn(caches, {
    version: "two",
    texts: { [`${basePath}/favicon.svg`]: "new" },
  });
  await newer.keptFiles.keepAll();
  expect(newer.fetched.map(({ address }) => address).sort()).toEqual([
    pageAddress,
    `${basePath}/favicon.svg`,
  ]);
  const texts = caches.textsByCache.get(newer.cacheName)!;
  expect(texts.size).toBe(filePaths.length);
  expect(texts.get(`${basePath}/favicon.svg`)).toBe("new");
});

test("PG-18.4 when one file cannot be had, nothing of the version stays and the old one is whole", async () => {
  const caches = new MemoryCaches();
  const older = versionOn(caches);
  await older.keptFiles.keepAll();
  const newer = versionOn(caches, { version: "two", texts: { [`${basePath}/favicon.svg`]: null } });
  await expect(newer.keptFiles.keepAll()).rejects.toThrow("favicon.svg was answered with 404");
  expect(await caches.keys()).toEqual([older.cacheName]);
  expect(caches.textsByCache.get(older.cacheName)!.size).toBe(filePaths.length);
});

test("PG-18.4 a failure never deletes the cache that a worker of the same version uses", async () => {
  const caches = new MemoryCaches();
  const { keptFiles, cacheName } = versionOn(caches);
  await keptFiles.keepAll();
  const again = versionOn(caches, { texts: { [`${basePath}/favicon.svg`]: null } });
  await expect(again.keptFiles.keepAll()).rejects.toThrow();
  expect(caches.textsByCache.get(cacheName)!.size).toBe(filePaths.length);
});

test("PG-18.4 another version's page, or a page that is none of the app's, is not kept", async () => {
  for (const [strangePage, message] of [
    [page.replace("start.a1", "start.z9"), "another version's"],
    ["<h1>Checking your browser</h1>", "names no file"],
  ] as const) {
    const caches = new MemoryCaches();
    const { keptFiles } = versionOn(caches, { texts: { [pageAddress]: strangePage } });
    await expect(keptFiles.keepAll()).rejects.toThrow(message);
    expect(await caches.keys()).toEqual([]);
  }
});

test("PG-18.2 every address of the app gets the kept page, and a file its kept copy", async () => {
  const { keptFiles } = versionOn(new MemoryCaches());
  await keptFiles.keepAll();
  const answerText = async (request: AskedRequest) =>
    (await keptFiles.answerTo(request, origin))?.text();
  for (const path of ["/", "/?route=d/abc", "/d/abc?view=docs", "/tools/sql-formatter"]) {
    expect(await answerText(requestOf(`${basePath}${path}`, { mode: "navigate" })), path).toBe(
      page,
    );
  }
  expect(await answerText(requestOf(`${basePath}/favicon.svg`, { mode: "navigate" }))).toBe("icon");
  expect(await answerText(requestOf(`${basePath}/${workerFile}`))).toBe("worker");
});

test("PG-18.5 a file of an older version comes from that version's cache", async () => {
  const caches = new MemoryCaches();
  const { keptFiles } = versionOn(caches, { version: "two" });
  await keptFiles.keepAll();
  const olderFile = `${basePath}/_app/immutable/workers/pdf-old.js`;
  const olderCache = await caches.open(appFilesCacheName(basePath, "one"));
  await olderCache.put(olderFile, new Response("old pdf"));
  expect(await (await keptFiles.answerTo(requestOf(olderFile), origin))?.text()).toBe("old pdf");
  // One that nobody has is the network's to answer.
  const unknownFile = `${basePath}/_app/immutable/unknown.js`;
  expect(await keptFiles.answerTo(requestOf(unknownFile), origin)).toBeUndefined();
});

test("PG-18.3 the worker leaves everything else to the network", () => {
  const { keptFiles } = versionOn(new MemoryCaches());
  for (const request of [
    requestOf("https://raw.githubusercontent.com/octocat/shop/HEAD/db/schema.rb"),
    requestOf(`https://elsewhere.example${basePath}/`, { mode: "navigate" }),
    requestOf("/dbtablesketch/", { mode: "navigate" }),
    requestOf("/dbtablesketch/next/app/", { mode: "navigate" }),
    requestOf(`${basePath}/`, { method: "POST", mode: "navigate" }),
    requestOf(`${basePath}/service-worker.js`),
    requestOf(`${basePath}/unknown.json`),
  ]) {
    expect(keptFiles.answerTo(request, origin), request.url).toBeNull();
  }
});
