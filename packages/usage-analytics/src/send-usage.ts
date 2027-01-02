// The only way to count something (WS-11.4). It takes names from usage-names.ts and refuses every
// other value at run time too, so a mistake in a caller sends nothing instead of somebody's words.
import type { UsageChoice } from "./choice";
import type { ContainerPage } from "./load-container";
import {
  actionNames,
  pageNames,
  usageSiteOrigin,
  type ActionName,
  type HandedOverEvent,
  type HandedOverName,
  type KindOfAction,
  type PageName,
  type SiteVersion,
} from "./usage-names";

export type UsageSenderOptions = {
  /** The window, whose `dataLayer` the container reads. */
  page: ContainerPage;
  /** Read before every count, so that a No thanks holds at once. */
  choice: () => UsageChoice | null;
  /** `document.referrer`, of which only the origin of another site is passed on. */
  referrer: string;
  /** Told with every page and action, from `siteVersionOf`. */
  siteVersion: SiteVersion;
  /** The paths below `/docs/` that the site has, from its build; none for the app. */
  docsPaths?: readonly string[];
};

/** Both say whether it was counted. */
export type UsageSender = {
  countPage: (name: PageName) => boolean;
  countAction: <Name extends ActionName>(
    name: Name,
    ...kind: [KindOfAction<Name>] extends [never] ? [] : [kind: KindOfAction<Name>]
  ) => boolean;
};

const docsPagePrefix = "docs: ";

/** Where a page is counted, or null when it is in no list. */
function pathOfPage(name: string, docsPaths: readonly string[]): string | null {
  if (Object.hasOwn(pageNames, name)) {
    return pageNames[name as keyof typeof pageNames];
  }
  const docsPath = docsPaths.find((path) => path !== "" && name === `${docsPagePrefix}${path}`);
  return docsPath === undefined ? null : `/docs/${docsPath}/`;
}

/**
 * Told where there is nothing to tell. Google's tag may take the browser's own referrer in place of
 * an empty one, and in the app that could hold a diagram's id. Our home page is always the same
 * address, and Google Analytics takes it for a visit inside the site.
 */
const noOtherSite = `${usageSiteOrigin}/`;

/** The origin of another website, and our home page for our own, for an app and for none. */
function otherSiteOf(referrer: string, pageHostname: string): string {
  if (!URL.canParse(referrer)) {
    return noOtherSite;
  }
  const { protocol, hostname, origin } = new URL(referrer);
  // The page's own host too, wherever it is served: a deep link into the app is sent on by the
  // site's page for unknown addresses, which the browser then names as the referrer.
  const isOwnSite = [new URL(usageSiteOrigin).hostname, pageHostname].some(
    (ownHostname) => hostname === ownHostname || hostname.endsWith(`.${ownHostname}`),
  );
  return /^https?:$/.test(protocol) && !isOwnSite ? origin : noOtherSite;
}

export function createUsageSender({
  page,
  choice,
  referrer,
  siteVersion,
  docsPaths = [],
}: UsageSenderOptions): UsageSender {
  let pageReferrer = otherSiteOf(referrer, page.location.hostname);

  function send(
    values: Partial<Record<HandedOverName, string>> & { event: HandedOverEvent },
  ): boolean {
    if (choice() !== "accepted") {
      return false;
    }
    (page.dataLayer ??= []).push({ ...values, site_version: siteVersion });
    return true;
  }

  return {
    countPage(name) {
      const path = pathOfPage(name, docsPaths);
      if (path === null) {
        return false;
      }
      const isCounted = send({
        event: "page_counted",
        page_name: name,
        page_address: `${usageSiteOrigin}${path}`,
        page_referrer: pageReferrer,
      });
      if (isCounted) {
        // The next page was reached from this one, which nobody is told.
        pageReferrer = noOtherSite;
      }
      return isCounted;
    },
    countAction(name, ...givenKind) {
      if (!Object.hasOwn(actionNames, name)) {
        return false;
      }
      const kind = (givenKind as readonly string[])[0];
      const kinds: readonly string[] = actionNames[name];
      const isKnownKind = kinds.length === 0 ? kind === undefined : kinds.includes(kind ?? "");
      if (!isKnownKind) {
        return false;
      }
      // The data layer keeps old values, so an action without a kind says so.
      return send({ event: "action_counted", action_name: name, action_kind: kind ?? "" });
    },
  };
}
