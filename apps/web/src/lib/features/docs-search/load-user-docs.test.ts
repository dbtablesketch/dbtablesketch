import { afterEach, beforeEach, expect, test, vi } from "vitest";

const emptyDocs = { pages: [] };

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("NV-12.4 the docs are fetched once, also when they are asked for again before the answer", async () => {
  const fetchFile = vi.fn(async () => Response.json(emptyDocs));
  vi.stubGlobal("fetch", fetchFile);
  const { loadUserDocs } = await import("./load-user-docs.ts");
  const answers = await Promise.all([loadUserDocs(), loadUserDocs()]);
  expect(answers).toEqual([emptyDocs, emptyDocs]);
  await loadUserDocs();
  expect(fetchFile).toHaveBeenCalledTimes(1);
});

test("NV-12.4 after a failure the next call fetches the docs again", async () => {
  const fetchFile = vi
    .fn(async () => Response.json(emptyDocs))
    .mockRejectedValueOnce(new TypeError("Failed to fetch"));
  vi.stubGlobal("fetch", fetchFile);
  const { loadUserDocs } = await import("./load-user-docs.ts");
  await expect(loadUserDocs()).rejects.toThrow("Failed to fetch");
  await expect(loadUserDocs()).resolves.toEqual(emptyDocs);
  expect(fetchFile).toHaveBeenCalledTimes(2);
});
