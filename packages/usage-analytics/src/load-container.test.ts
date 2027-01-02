import { expect, test } from "vitest";

import { googleIdsOf } from "./google-ids";
import { loadContainer, stopUsageAnalytics } from "./load-container";
import { handedOver, pageForTests } from "./page-for-tests";

const ids = { containerId: "GTM-ABC1234", measurementId: "G-XYZ9876543" };
const disableSwitch = `ga-disable-${ids.measurementId}`;

const startingValues = {
  page_location: "https://dbtablesketch.com/",
  page_title: "home",
  page_referrer: "https://dbtablesketch.com/",
  send_page_view: false,
};

test("WS-11.1 both IDs are needed, each in its own form", () => {
  expect(googleIdsOf(ids.containerId, ids.measurementId)).toEqual(ids);
  for (const [containerId, measurementId] of [
    [undefined, undefined],
    ["", ""],
    ["not-set", "not-set"],
    [ids.containerId, "not-set"],
    ["not-set", ids.measurementId],
    [ids.measurementId, ids.containerId],
    [`${ids.containerId}&l=other`, ids.measurementId],
    [` ${ids.containerId}`, ids.measurementId],
    [ids.containerId, `${ids.measurementId}\n`],
  ]) {
    expect(googleIdsOf(containerId, measurementId)).toBeNull();
  }
});

test("WS-11.1 IDs of another form load nothing", () => {
  const { page, scripts } = pageForTests();
  expect(loadContainer(page, { ...ids, containerId: "not-set" }, "accepted")).toBe(false);
  expect(scripts).toEqual([]);
  expect(page.dataLayer).toBeUndefined();
});

test("WS-11.2 nothing is loaded before the visitor agrees", () => {
  for (const choice of [null, "declined"] as const) {
    const { page, scripts, cookieWrites } = pageForTests();
    expect(loadContainer(page, ids, choice)).toBe(false);
    expect(scripts).toEqual([]);
    expect(cookieWrites).toEqual([]);
    expect(page.dataLayer).toBeUndefined();
  }
});

test("WS-11.2 after an Accept the consent is told first, for statistics alone", () => {
  const { page, scripts } = pageForTests();
  expect(loadContainer(page, ids, "accepted")).toBe(true);
  expect(handedOver(page)).toEqual([
    [
      "consent",
      "default",
      {
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
        analytics_storage: "denied",
        functionality_storage: "denied",
        personalization_storage: "denied",
      },
    ],
    ["set", startingValues],
    ["consent", "update", { analytics_storage: "granted" }],
    { measurement_id: ids.measurementId },
    { event: "gtm.js", "gtm.start": expect.any(Number) },
  ]);
  // Google ignores a command that is an array.
  expect(Array.isArray(page.dataLayer![0])).toBe(false);
  expect(scripts).toEqual([
    {
      id: "usage-analytics-container",
      async: true,
      src: `https://www.googletagmanager.com/gtm.js?id=${ids.containerId}`,
    },
  ]);
});

test("WS-11.4 Google's tag gets fixed values before it starts, and no page view of its own", () => {
  const { page } = pageForTests();
  loadContainer(page, ids, "accepted");
  const commands = handedOver(page);
  const startOfContainer = commands.findIndex(
    (command) => !Array.isArray(command) && "gtm.start" in (command as object),
  );
  const fixedValues = commands.findIndex(
    (command) => Array.isArray(command) && command[0] === "set",
  );
  expect(commands[fixedValues]).toEqual(["set", startingValues]);
  expect(fixedValues).toBeLessThan(startOfContainer);
});

test("WS-11.3 taking the choice back stops Google, and a new Accept adds no second script", () => {
  const { page, scripts } = pageForTests();
  loadContainer(page, ids, "accepted");
  stopUsageAnalytics(page, ids);
  expect(handedOver(page).at(-1)).toEqual(["consent", "update", { analytics_storage: "denied" }]);
  expect(page).toHaveProperty([disableSwitch], true);

  loadContainer(page, ids, "accepted");
  expect(scripts).toHaveLength(1);
  expect(handedOver(page).at(-1)).toEqual(["consent", "update", { analytics_storage: "granted" }]);
  expect(page).toHaveProperty([disableSwitch], false);
});

test("WS-11.3 taking the choice back deletes the cookies of Google Analytics and no other", () => {
  const { page, cookieWrites } = pageForTests({
    hostname: "www.dbtablesketch.com",
    cookies: "theme=dark; _ga=GA1.1.1; _ga_XYZ9876543=GS2.1.s1; my_ga=1; _gallery=2",
  });
  stopUsageAnalytics(page, ids);
  expect(cookieWrites).toEqual(
    ["_ga", "_ga_XYZ9876543"].flatMap((name) => [
      `${name}=; path=/; max-age=0`,
      `${name}=; path=/; max-age=0; domain=www.dbtablesketch.com`,
      `${name}=; path=/; max-age=0; domain=dbtablesketch.com`,
    ]),
  );
});

test("WS-11.3 a No thanks without an Accept before it tells Google nothing", () => {
  const { page } = pageForTests({ hostname: "localhost" });
  stopUsageAnalytics(page, ids);
  expect(page.dataLayer).toBeUndefined();
});
