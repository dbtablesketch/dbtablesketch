import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

import { countedPageName, isAskedOn, pageNamesOfRoutes } from "./usage-pages.ts";

const routesFolder = fileURLToPath(new URL("../../../routes", import.meta.url));

/** Whether the route, or a layout above it, is only in the build for a server. */
function isServerRoute(route: string): boolean {
  const isServerOnly = (file: string) =>
    existsSync(file) && readFileSync(file, "utf8").includes("loadServerOnlyPage");
  if (isServerOnly(join(routesFolder, route, "+page.ts"))) {
    return true;
  }
  for (let folder = route; folder !== "/"; folder = dirname(folder)) {
    if (isServerOnly(join(routesFolder, folder, "+layout.ts"))) {
      return true;
    }
  }
  return false;
}

const allRoutes = readdirSync(routesFolder, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith("+page.svelte"))
  .map((file) => `/${dirname(file)}`.replace(/^\/\.$/, "/"));

test("WS-11.4 every page of the published app has a name, and no other page has one", () => {
  const publishedRoutes = allRoutes.filter(
    (route) => !route.startsWith("/design-preview/") && !isServerRoute(route),
  );
  expect(Object.keys(pageNamesOfRoutes).sort()).toEqual(publishedRoutes.sort());
});

test("WS-11.4 a route without a name is not counted", () => {
  for (const route of [null, "/embed/[shareId]", "/snapshot/[snapshotId]", "toString"]) {
    expect(countedPageName(route)).toBeNull();
    expect(isAskedOn(route)).toBe(false);
  }
});

test("WS-11.2 the tour is counted and does not ask", () => {
  expect(countedPageName("/tour")).toBe("tour");
  expect(isAskedOn("/tour")).toBe(false);
  expect(isAskedOn("/d/[id]")).toBe(true);
});
