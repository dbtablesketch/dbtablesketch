// The usage analytics (WS-11), which are not part of the first load. The build's constant is read
// here itself, so a build for a server and every build without the IDs have none of the code (as in
// load-offline-app.ts).

/** Runs once the browser has nothing more urgent to do; Safari has no such call. */
function whenIdle(): Promise<void> {
  return new Promise((resolve) => {
    if ("requestIdleCallback" in globalThis) {
      requestIdleCallback(() => resolve(), { timeout: 4000 });
    } else {
      setTimeout(resolve, 1000);
    }
  });
}

/** Code that does not load leaves the app as it is: nothing is asked and nothing counted. */
const loadUsageComponents = __HAS_USAGE_ANALYTICS__
  ? () => import("./usage-components.ts").catch(() => null)
  : async () => null;

/**
 * Loads the question and the counting of pages once the page is idle; undefined where there is none.
 */
export const loadUsageVisitWhenIdle = __HAS_USAGE_ANALYTICS__
  ? async () => {
      await whenIdle();
      return (await loadUsageComponents())?.UsageVisit ?? null;
    }
  : undefined;

/** The choice in Preferences (WS-11.3). */
export const loadUsageChoiceSection = __HAS_USAGE_ANALYTICS__
  ? async () => (await loadUsageComponents())?.UsageChoiceSection ?? null
  : undefined;
