import { readFileSync } from "node:fs";

import { afterEach, expect, test, vi } from "vitest";

import { fetchUserDocs } from "./user-docs-file.ts";

const generatedFile = new URL("./user-docs.generated.json", import.meta.url);

afterEach(() => {
  vi.unstubAllGlobals();
});

test("NV-12.1 the app reads the file that its build wrote from the user docs", async () => {
  const askedAddresses: string[] = [];
  vi.stubGlobal("fetch", async (address: string) => {
    askedAddresses.push(address);
    return new Response(readFileSync(generatedFile));
  });
  const { pages } = await fetchUserDocs();
  expect(askedAddresses).toEqual([expect.stringContaining("user-docs.generated")]);
  expect(pages.map((page) => page.address)).toContain("docs/editor/canvas/");
});

test("a file that is not there is an error, also where the app's page answers for it", async () => {
  vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
  await expect(fetchUserDocs()).rejects.toThrow("404");
  vi.stubGlobal("fetch", async () => new Response("<!doctype html>"));
  await expect(fetchUserDocs()).rejects.toThrow();
});
