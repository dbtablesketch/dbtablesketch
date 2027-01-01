import { expect, test } from "bun:test";

import {
  analyticsProblems,
  describeEvent,
  eventsOf,
  isGoogleRequest,
  type SentRequest,
} from "./analytics-requests";

const collectAddress = "https://region1.google-analytics.com/g/collect";

function requestOf(values: Record<string, string>, eventLines: string[] = []): SentRequest {
  return {
    address: `${collectAddress}?${new URLSearchParams(values)}`,
    headers: {},
    body: eventLines.join("\r\n"),
  };
}

const editorPage = {
  en: "page_view",
  dl: "https://dbtablesketch.com/app/d/",
  dt: "diagram editor",
  dr: "https://dbtablesketch.com/",
  "ep.site_version": "beta",
};

test("the events of a request have its address, title and referrer", () => {
  const [event] = eventsOf(requestOf(editorPage));
  expect(describeEvent(event!)).toBe(
    "page_view  address=https://dbtablesketch.com/app/d/  title=diagram editor  " +
      "referrer=https://dbtablesketch.com/  site_version=beta",
  );
  const events = eventsOf(
    requestOf({ ...editorPage, en: "" }, [
      "en=page_view",
      "en=action_counted&ep.action_name=diagram%20created&dt=tools",
    ]),
  );
  expect(events.map(({ name, pageTitle }) => [name, pageTitle])).toEqual([
    ["page_view", "diagram editor"],
    ["action_counted", "tools"],
  ]);
  expect(events[1]!.ownValues).toEqual({ site_version: "beta", action_name: "diagram created" });
});

test("a request for the container has no event", () => {
  const address = "https://www.googletagmanager.com/gtm.js?id=GTM-FIXTURE";
  expect(eventsOf({ address, headers: {}, body: "" })).toEqual([]);
  expect(isGoogleRequest(address)).toBe(true);
  expect(isGoogleRequest("https://www.google.co.uk/ads/ga-audiences")).toBe(true);
  expect(isGoogleRequest("https://dbtablesketch.com/google.com/")).toBe(false);
  expect(isGoogleRequest("https://notgoogle-analytics.com/")).toBe(false);
});

test("names from the fixed lists are fine", () => {
  const docsPage = {
    ...editorPage,
    dl: "https://dbtablesketch.com/docs/editor/tables/",
    dt: "docs: editor/tables",
    dr: "https://search.example",
  };
  expect(analyticsProblems([requestOf(editorPage), requestOf(docsPage)], ["wombat"])).toEqual([]);
});

test("the browser's own address, title or referrer is a problem", () => {
  for (const [values, problem] of [
    [{ dl: "https://dbtablesketch.com/app/d/0199-wombat" }, "address"],
    [{ dl: "https://dbtablesketch.com/docs/?q=text" }, "address"],
    [{ dl: "https://dbtablesketch.com/app/#ddl=text" }, "address"],
    [{ dt: "Wombat takeover - DBTableSketch" }, "title"],
    [{ dr: "https://dbtablesketch.com/app/d/0199" }, "referrer"],
    [{ dr: "https://search.example/find?q=text" }, "referrer"],
  ] as const) {
    const problems = analyticsProblems([requestOf({ ...editorPage, ...values })], []);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`page_view: the ${problem}`);
  }
  expect(analyticsProblems([requestOf({ en: "scroll", dt: "home" })], [])).toHaveLength(1);
});

test("a diagram's words are found wherever they are, encoded too", () => {
  const encodedTwice = encodeURIComponent(encodeURIComponent("/d/Wombat takeover"));
  const requests: SentRequest[] = [
    requestOf({ ...editorPage, "ep.more": encodedTwice }),
    {
      ...requestOf(editorPage),
      headers: { referer: "https://dbtablesketch.com/wombat%20takeover" },
    },
    requestOf(editorPage, ["en=scroll&ep.text=WOMBAT+x&ep.part=wombat%20takeover"]),
  ];
  expect(analyticsProblems(requests, ["Wombat takeover"])).toHaveLength(3);
});

test("a request for advertising is a problem", () => {
  const address = "https://stats.g.doubleclick.net/g/collect?v=2";
  expect(analyticsProblems([{ address, headers: {}, body: "" }], [])[0]).toContain("advertising");
});
