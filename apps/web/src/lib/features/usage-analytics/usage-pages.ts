// The app's pages as they are counted (WS-11.4), by their route, which has no id, name or text in it.
import type { PageName } from "@dbtablesketch/usage-analytics";

export const pageNamesOfRoutes = {
  "/": "diagram list",
  "/d/[id]": "diagram editor",
  "/d/[id]/versions/[versionId]": "diagram version",
  "/d/[id]/docs/[...tablePath]": "diagram docs",
  "/tools": "tools",
  "/tools/sql-to-diagram": "tools: sql to diagram",
  "/tools/dbml-to-diagram": "tools: dbml to diagram",
  "/tools/sql-formatter": "tools: sql formatter",
  "/tools/ai-prompts": "tools: ai prompts",
  "/tour": "tour",
} as const satisfies Record<string, PageName>;

/** Null for a route that is not counted: an unknown address, and the pages of a server. */
export function countedPageName(routeId: string | null): PageName | null {
  return routeId !== null && Object.hasOwn(pageNamesOfRoutes, routeId)
    ? pageNamesOfRoutes[routeId as keyof typeof pageNamesOfRoutes]
    : null;
}

/** The question is asked on the pages that are counted, but for the tour, which it would disturb. */
export function isAskedOn(routeId: string | null): boolean {
  return countedPageName(routeId) !== null && routeId !== "/tour";
}
