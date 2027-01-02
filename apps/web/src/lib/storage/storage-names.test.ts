import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, expect, test, vi } from "vitest";

import { storageNameAt } from "./storage-names.ts";

const stableBasePath = "/dbtablesketch/app";
const betaBasePath = "/dbtablesketch/next/app";

/**
 * Every name the app keeps something under, as people's browsers have them. One that changes or
 * goes loses what is kept under it, so a line here changes only with a step that moves it.
 */
const todaysNames = [
  "dbtablesketch",
  "dbtablesketch-app-files",
  "dbtablesketch-assistant",
  "dbtablesketch-assistant-chats",
  "dbtablesketch-diagram-${diagramId}",
  "dbtablesketch-file-transfer",
  "dbtablesketch-playground",
  "dbtablesketch-save",
  "dbtablesketch-tab-locks",
  "dbtablesketch.account-draft",
  "dbtablesketch.agent-tools",
  "dbtablesketch.api-token-draft",
  "dbtablesketch.assistant-consent.${accountId}.${host}",
  "dbtablesketch.assistant-own-key-consent.${accountId}.${host}",
  "dbtablesketch.clipboard",
  "dbtablesketch.editor-layout",
  "dbtablesketch.email-confirmation-token",
  "dbtablesketch.invitation-token",
  "dbtablesketch.looked-for-new-version",
  "dbtablesketch.save-to-account",
  "dbtablesketch.saving-preferences",
  "dbtablesketch.sql-formatter",
  "dbtablesketch.storage-persistence",
  "dbtablesketch.tool-text",
  "dbtablesketch.tour-offer",
  "dbtablesketch.tour-offer.${accountId}",
  "dbtablesketch.unchanged-template-diagrams",
  "dbtablesketch.untouched-diagrams",
  "dbtablesketch.usage-choice",
  "dbtablesketch.view-preferences",
  "dbtablesketch.viewport.${diagramId}",
  "dbtablesketch:agent-program",
  "dbtablesketch:dashboard-place",
  "dbtablesketch:dashboard-sort",
  "mode-watcher-mode",
  "mode-watcher-theme",
];

/** The names in the app's source: what stands in each call of storageName. */
function namesInSource(): string[] {
  const sourceFolder = fileURLToPath(new URL("../../", import.meta.url));
  const names = readdirSync(sourceFolder, { recursive: true, encoding: "utf8" })
    .filter((path) => /\.(ts|svelte)$/.test(path) && !path.endsWith(".test.ts"))
    .flatMap((path) => {
      const source = readFileSync(join(sourceFolder, path), "utf8");
      return [...source.matchAll(/\bstorageName\(\s*(["'`])(.+?)\1/g)].map((match) => match[2]!);
    });
  return [...new Set(names)].sort();
}

afterEach(() => {
  vi.doUnmock("./app-base-path.ts");
  vi.resetModules();
});

/** The names that modules of the app really have in the build at a base path. */
async function namesOfBuildAt(appBasePath: string): Promise<string[]> {
  vi.resetModules();
  vi.doMock("./app-base-path.ts", () => ({ appBasePath }));
  const database = await import("./browser-database.ts");
  const tabLock = await import("./tab-lock.ts");
  const place = await import("./account-place.ts");
  return [
    database.browserDatabaseName,
    database.playgroundDatabaseName,
    tabLock.tabLockChannelName,
    tabLock.tabLockName("shop"),
    place.rememberedPlaceKey,
  ];
}

test("WS-04.2 the app at /app/ keeps everything under the names it had before there were two", () => {
  expect(namesInSource()).toEqual([...todaysNames].sort());
  for (const basePath of [stableBasePath, "/app", ""]) {
    expect(todaysNames.map((name) => storageNameAt(basePath, name))).toEqual(todaysNames);
  }
});

test("WS-04.2 the beta at /next/app/ has no name in common with the app at /app/", () => {
  const betaNames = namesInSource().map((name) => storageNameAt(betaBasePath, name));
  expect(new Set(betaNames).size).toBe(todaysNames.length);
  expect(betaNames.filter((name) => todaysNames.includes(name))).toEqual([]);
});

test("WS-04.2 a folder window's id is one the browser takes in the beta too", () => {
  expect(storageNameAt(betaBasePath, "dbtablesketch-save")).toMatch(/^[\w-]{1,32}$/);
});

test("WS-04.2 each build opens the databases and locks of its own app", async () => {
  expect(await namesOfBuildAt(stableBasePath)).toEqual([
    "dbtablesketch",
    "dbtablesketch-playground",
    "dbtablesketch-tab-locks",
    "dbtablesketch-diagram-shop",
    "dbtablesketch:dashboard-place",
  ]);
  expect(await namesOfBuildAt(betaBasePath)).toEqual([
    "next-dbtablesketch",
    "next-dbtablesketch-playground",
    "next-dbtablesketch-tab-locks",
    "next-dbtablesketch-diagram-shop",
    "next-dbtablesketch:dashboard-place",
  ]);
});
