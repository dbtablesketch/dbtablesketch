// Loads the Google Tag Manager container once the visitor has agreed, and stops it again (WS-11.1
// to WS-11.3). The container reads the measurement ID from the page's data, so its file in the
// repository names none (D41).
import type { UsageChoice } from "./choice";
import { type GoogleIds, googleIdsOf } from "./google-ids";
import { usageSiteOrigin } from "./usage-names";

/** The parts of a window that are needed. */
export type ContainerPage = {
  dataLayer?: unknown[];
  readonly document: Pick<Document, "getElementById" | "createElement" | "head" | "cookie">;
  readonly location: { readonly hostname: string };
};

/**
 * What Google's tag takes while it starts, before the container's own settings count (WS-11.4).
 * Without them it sends a page view of its own with the browser's address and title, which in the
 * app are a diagram's id. Each page and action we count brings its own values.
 */
const startingValues = {
  page_location: `${usageSiteOrigin}/`,
  page_title: "home",
  page_referrer: `${usageSiteOrigin}/`,
  send_page_view: false,
};

const scriptElementId = "usage-analytics-container";

/** Google's own way to tell a tag something: the `arguments` object, where an array is ignored. */
function tellGoogle(page: ContainerPage, ...command: unknown[]): void {
  const dataLayer = (page.dataLayer ??= []);
  const gtag: (...words: unknown[]) => void = function () {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  gtag(...command);
}

/** Google's switch that keeps a measurement ID from sending anything. */
function setCountingOff(page: ContainerPage, measurementId: string, isOff: boolean): void {
  (page as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = isOff;
}

/**
 * Adds the container's script once, and says whether it is there. Does nothing without an Accept.
 * Called again after the choice was taken back and given again, it only turns the counting on.
 */
export function loadContainer(
  page: ContainerPage,
  ids: GoogleIds,
  choice: UsageChoice | null,
): boolean {
  const checkedIds = googleIdsOf(ids.containerId, ids.measurementId);
  if (choice !== "accepted" || checkedIds === null) {
    return false;
  }
  const { containerId, measurementId } = checkedIds;
  const isLoaded = page.document.getElementById(scriptElementId) !== null;
  setCountingOff(page, measurementId, false);
  if (!isLoaded) {
    tellGoogle(page, "consent", "default", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "denied",
      functionality_storage: "denied",
      personalization_storage: "denied",
    });
    tellGoogle(page, "set", startingValues);
  }
  tellGoogle(page, "consent", "update", { analytics_storage: "granted" });
  if (isLoaded) {
    return true;
  }
  page.dataLayer!.push({ measurement_id: measurementId });
  page.dataLayer!.push({ event: "gtm.js", "gtm.start": Date.now() });
  const script = page.document.createElement("script");
  script.id = scriptElementId;
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${containerId}`;
  page.document.head.append(script);
  return true;
}

/** The names of Google Analytics' cookies among those of the page: `_ga` and `_ga_<ID>`. */
function analyticsCookieNames(cookieText: string): string[] {
  return cookieText
    .split(";")
    .map((cookie) => cookie.split("=", 1)[0]!.trim())
    .filter((name) => /^_ga(_[A-Z0-9]+)?$/.test(name));
}

/** The host and every domain above it, since Google sets its cookies on the topmost it can. */
function cookieDomainsOf(hostname: string): string[] {
  const labels = hostname.split(".");
  return labels.slice(0, -1).map((_label, index) => labels.slice(index).join("."));
}

/** Stops the counting at once and deletes the cookies it set. Keep the choice before it. */
export function stopUsageAnalytics(page: ContainerPage, ids: GoogleIds): void {
  setCountingOff(page, ids.measurementId, true);
  if (page.document.getElementById(scriptElementId) !== null) {
    tellGoogle(page, "consent", "update", { analytics_storage: "denied" });
  }
  for (const name of analyticsCookieNames(page.document.cookie)) {
    const expiredCookie = `${name}=; path=/; max-age=0`;
    page.document.cookie = expiredCookie;
    for (const domain of cookieDomainsOf(page.location.hostname)) {
      page.document.cookie = `${expiredCookie}; domain=${domain}`;
    }
  }
}
