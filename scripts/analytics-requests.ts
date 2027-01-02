// Reads what a page sent to Google, for the check of the real container
// (apps/web/tests/live-analytics/, WS-11.5): each event with the address, title and referrer that
// Google Analytics gets, and what in it should not be there.
import { pageNames, usageSiteOrigin } from "../packages/usage-analytics/src/usage-names";

/** A request as the browser sent it. */
export type SentRequest = { address: string; headers: Record<string, string>; body: string };

/** One event of Google Analytics; a value that was not sent is null. */
export type AnalyticsEvent = {
  name: string;
  pageAddress: string | null;
  pageTitle: string | null;
  pageReferrer: string | null;
  /** Our own values: `action_name`, `action_kind` and `site_version`. */
  ownValues: Record<string, string>;
};

const googleDomains = [
  "google.com",
  "google-analytics.com",
  "googletagmanager.com",
  "analytics.google.com",
  "doubleclick.net",
  "googleadservices.com",
  "googlesyndication.com",
];
const advertisingDomains = ["doubleclick.net", "googleadservices.com", "googlesyndication.com"];

function isOnDomain(address: string, domains: readonly string[]): boolean {
  const { hostname } = new URL(address);
  return domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

export function isGoogleRequest(address: string): boolean {
  // Google's own addresses of a country, such as www.google.de, count too.
  return (
    isOnDomain(address, googleDomains) || /(^|\.)google\.[a-z.]+$/.test(new URL(address).hostname)
  );
}

/**
 * The events of a request to Google Analytics, and none for any other request. Several events share
 * one request: what they have in common is in its address, and each has a line of the body.
 */
export function eventsOf({ address, body }: SentRequest): AnalyticsEvent[] {
  const { pathname, searchParams } = new URL(address);
  if (!pathname.endsWith("/g/collect")) {
    return [];
  }
  const eventLines = body.split(/\r?\n/).filter((line) => line.includes("="));
  return (eventLines.length === 0 ? [""] : eventLines).map((eventLine) => {
    const values = new Map([...searchParams, ...new URLSearchParams(eventLine)]);
    return {
      name: values.get("en") ?? "",
      pageAddress: values.get("dl") ?? null,
      pageTitle: values.get("dt") ?? null,
      pageReferrer: values.get("dr") ?? null,
      ownValues: Object.fromEntries(
        [...values]
          .filter(([key]) => key.startsWith("ep."))
          .map(([key, value]) => [key.slice("ep.".length), value]),
      ),
    };
  });
}

const fixedAddresses: readonly string[] = Object.values(pageNames).map(
  (path) => `${usageSiteOrigin}${path}`,
);

function eventProblems(event: AnalyticsEvent): string[] {
  const problems: string[] = [];
  const { name, pageAddress, pageTitle, pageReferrer } = event;
  const isDocsPage =
    pageAddress !== null &&
    pageAddress.startsWith(`${usageSiteOrigin}/docs/`) &&
    !/[?#]/.test(pageAddress);
  if (pageAddress === null || (!isDocsPage && !fixedAddresses.includes(pageAddress))) {
    problems.push(`${name}: the address ${pageAddress} is not one of the fixed ones`);
  }
  if (
    pageTitle === null ||
    (!Object.hasOwn(pageNames, pageTitle) && !pageTitle.startsWith("docs: "))
  ) {
    problems.push(`${name}: the title ${pageTitle} is not the name of a page`);
  }
  // Nothing, our home page, or the origin of another site.
  const isReferrerFine =
    pageReferrer === null ||
    pageReferrer === `${usageSiteOrigin}/` ||
    (URL.canParse(pageReferrer) &&
      [pageReferrer, `${pageReferrer}/`].includes(`${new URL(pageReferrer).origin}/`) &&
      new URL(pageReferrer).origin !== usageSiteOrigin);
  if (!isReferrerFine) {
    problems.push(`${name}: the referrer ${pageReferrer} says more than a site's origin`);
  }
  return problems;
}

/** The text of a request as it was sent, and after each time its percent signs are undone. */
function readableText({ address, headers, body }: SentRequest): string {
  const texts = [[address, ...Object.values(headers), body].join("\n")];
  for (;;) {
    const text = texts.at(-1)!;
    const decodedText = text.replaceAll("+", " ").replace(/(%[0-9a-f]{2})+/gi, (bytes) => {
      try {
        return decodeURIComponent(bytes);
      } catch {
        return bytes;
      }
    });
    if (decodedText === text) {
      return texts.join("\n").toLowerCase();
    }
    texts.push(decodedText);
  }
}

/** What is wrong with the requests to Google; `secretTexts` are words and ids of a diagram. */
export function analyticsProblems(
  sentRequests: readonly SentRequest[],
  secretTexts: readonly string[],
): string[] {
  return sentRequests.flatMap((sentRequest) => {
    const text = readableText(sentRequest);
    const { origin, pathname } = new URL(sentRequest.address);
    return [
      ...(isOnDomain(sentRequest.address, advertisingDomains)
        ? [`A request to ${origin}${pathname}, which is for advertising`]
        : []),
      ...secretTexts
        .filter((secretText) => text.includes(secretText.toLowerCase()))
        .map((secretText) => `"${secretText}" is in a request to ${origin}${pathname}`),
      ...eventsOf(sentRequest).flatMap(eventProblems),
    ];
  });
}

/** One line for a person to read. */
export function describeEvent(event: AnalyticsEvent): string {
  const ownValues = Object.entries(event.ownValues).map(([name, value]) => `${name}=${value}`);
  return [
    event.name,
    `address=${event.pageAddress}`,
    `title=${event.pageTitle}`,
    `referrer=${event.pageReferrer}`,
    ...ownValues,
  ].join("  ");
}
