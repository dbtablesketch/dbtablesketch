import { expect, test } from "vitest";

import type { UsageChoice } from "./choice";
import { handedOver, pageForTests } from "./page-for-tests";
import { createUsageSender, type UsageSender } from "./send-usage";
import {
  actionNames,
  docsPageName,
  handedOverEvents,
  handedOverNames,
  pageNames,
  siteVersionOf,
  type SiteVersion,
} from "./usage-names";

/** What is told where there is nothing to tell. */
const homeAddress = "https://dbtablesketch.com/";

function senderForTests({
  choice = "accepted" as UsageChoice | null,
  referrer = "",
  docsPaths = ["editor/tables"],
  siteVersion = "stable" as SiteVersion,
} = {}) {
  const { page } = pageForTests();
  const sender = createUsageSender({
    page,
    choice: () => choice,
    referrer,
    siteVersion,
    docsPaths,
  });
  return { page, sender };
}

/** The sender as a caller without types has it. */
type UntypedSender = {
  countPage: (...values: unknown[]) => boolean;
  countAction: (...values: unknown[]) => boolean;
};

function untyped(sender: UsageSender): UntypedSender {
  return sender as unknown as UntypedSender;
}

test("WS-11.4 a page is counted by its name and a fixed address", () => {
  const { page, sender } = senderForTests();
  expect(sender.countPage("diagram editor")).toBe(true);
  expect(sender.countPage(docsPageName("editor/tables"))).toBe(true);
  expect(sender.countPage(docsPageName(""))).toBe(true);
  expect(handedOver(page)).toEqual([
    {
      event: "page_counted",
      page_name: "diagram editor",
      page_address: "https://dbtablesketch.com/app/d/",
      page_referrer: homeAddress,
      site_version: "stable",
    },
    {
      event: "page_counted",
      page_name: "docs: editor/tables",
      page_address: "https://dbtablesketch.com/docs/editor/tables/",
      page_referrer: homeAddress,
      site_version: "stable",
    },
    {
      event: "page_counted",
      page_name: "docs",
      page_address: "https://dbtablesketch.com/docs/",
      page_referrer: homeAddress,
      site_version: "stable",
    },
  ]);
});

test("WS-11.4 an action is counted by its name and its kind", () => {
  const { page, sender } = senderForTests();
  expect(sender.countAction("diagram exported", "png")).toBe(true);
  expect(sender.countAction("tour started")).toBe(true);
  expect(handedOver(page)).toEqual([
    {
      event: "action_counted",
      action_name: "diagram exported",
      action_kind: "png",
      site_version: "stable",
    },
    {
      event: "action_counted",
      action_name: "tour started",
      action_kind: "",
      site_version: "stable",
    },
  ]);
});

test("WS-11.4 the site's version is stable or beta, and nothing else of the build", () => {
  expect(siteVersionOf("stable")).toBe("stable");
  for (const buildChannel of ["beta", "dev", "my-secret-build", "", null]) {
    expect(siteVersionOf(buildChannel)).toBe("beta");
  }
  const { page, sender } = senderForTests({ siteVersion: "beta" });
  sender.countPage("home");
  sender.countAction("tour started");
  expect(page.dataLayer).toMatchObject([{ site_version: "beta" }, { site_version: "beta" }]);
});

test("WS-11.4 every name and kind of the lists is taken", () => {
  const { page, sender } = senderForTests();
  const { countPage, countAction } = untyped(sender);
  for (const name of Object.keys(pageNames)) {
    expect(countPage(name), name).toBe(true);
  }
  for (const [name, kinds] of Object.entries(actionNames)) {
    for (const kind of kinds.length === 0 ? [undefined] : kinds) {
      expect(countAction(name, kind), `${name} ${kind}`).toBe(true);
    }
  }
  expect(JSON.stringify(handedOver(page))).not.toMatch(/[?#]/);
  const entries = handedOver(page) as Record<string, string>[];
  const usedNames = new Set(entries.flatMap((entry) => Object.keys(entry)));
  // measurement_id comes from loadContainer.
  expect([...usedNames, "measurement_id"].sort()).toEqual([...handedOverNames, "event"].sort());
  expect([...new Set(entries.map(({ event }) => event))]).toEqual([...handedOverEvents]);
  // An empty address or referrer would let Google's tag take the browser's own.
  for (const entry of entries.filter(({ event }) => event === "page_counted")) {
    expect(Object.values(entry), entry.page_name).not.toContain("");
  }
});

test("WS-11.4 what is not in the lists is refused at run time too", () => {
  const { page, sender } = senderForTests();
  const { countPage, countAction } = untyped(sender);
  for (const name of [
    "My secret shop",
    "Home",
    "",
    "toString",
    "__proto__",
    "docs: ",
    "docs: editor/secret",
    "docs: editor/tables?text=secret",
    "docs: editor/tables#secret",
    undefined,
    null,
    7,
    {},
  ]) {
    expect(countPage(name), String(name)).toBe(false);
  }
  for (const [name, kind] of [
    ["diagram renamed", "sql"],
    ["constructor", undefined],
    ["diagram exported", "My secret shop"],
    ["diagram exported", undefined],
    ["diagram exported", ""],
    ["diagram exported", ["png"]],
    ["template opened", "png"],
    ["tour started", "My secret shop"],
  ]) {
    expect(countAction(name, kind), `${String(name)} ${String(kind)}`).toBe(false);
  }
  expect(page.dataLayer).toBeUndefined();
});

test("WS-11.4 of where somebody came from only the origin of another site is told, once", () => {
  for (const [referrer, told] of [
    ["https://search.example/find?q=secret#part", "https://search.example"],
    ["https://dbtablesketch.com/app/d/secret", homeAddress],
    ["https://www.dbtablesketch.com/", homeAddress],
    ["https://notdbtablesketch.com/secret", "https://notdbtablesketch.com"],
    ["android-app://com.example.mail/secret", homeAddress],
    ["no address", homeAddress],
    ["", homeAddress],
  ] as const) {
    const { page, sender } = senderForTests({ referrer });
    sender.countPage("home");
    sender.countPage("download");
    expect(page.dataLayer, referrer).toMatchObject([
      { page_referrer: told },
      { page_referrer: homeAddress },
    ]);
  }
});

test("WS-11.4 the host that the page is served from is our own site too", () => {
  const { page } = pageForTests({ hostname: "localhost" });
  const sender = createUsageSender({
    page,
    choice: () => "accepted",
    referrer: "http://localhost:4173/app/d/secret",
    siteVersion: "beta",
  });
  sender.countPage("tools");
  expect(page.dataLayer).toMatchObject([{ page_referrer: homeAddress }]);
});

test("WS-11.2 without an Accept nothing is handed over", () => {
  for (const choice of [null, "declined"] as const) {
    const { page, sender } = senderForTests({ choice });
    expect(sender.countPage("home")).toBe(false);
    expect(sender.countAction("diagram created", "mysql")).toBe(false);
    expect(page.dataLayer).toBeUndefined();
  }
});

test("WS-11.3 a choice that is taken back holds from the next count on", () => {
  const { page } = pageForTests();
  let choice: UsageChoice = "accepted";
  const sender = createUsageSender({
    page,
    choice: () => choice,
    referrer: "",
    siteVersion: "stable",
  });
  expect(sender.countPage("home")).toBe(true);
  choice = "declined";
  expect(sender.countPage("download")).toBe(false);
  expect(page.dataLayer).toHaveLength(1);
});
