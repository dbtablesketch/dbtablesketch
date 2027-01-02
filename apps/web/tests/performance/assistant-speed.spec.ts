// Long answers of the assistant cost nobody their editor (AI-03.4, AI-03.5, AI-09.1), on the server build
// against the real binary and a provider inside the test, as in live-speed.spec.ts: 200 tables in ten
// parts, two Continues after 300 tables, a text of 128,000 tokens, and a kept chat of 200 long messages.
// A measurement may be made once more when a task is too long. What the tests check of the same answers
// is in tests/server/assistant-long-answers.spec.ts.
import { readFileSync } from "node:fs";

import type { Page, TestInfo } from "@playwright/test";

import {
  askAssistant,
  assistantButton,
  assistantField,
  assistantPanel,
  assistantTab,
  expectKeptChat,
  lastAnswer,
  replaceKeptChat,
  setAssistant,
  suggest,
} from "../server/assistant-steps";
import { openOnlineShopFromServer } from "../server/diagram-steps";
import { rightPanel } from "../server/discussion-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "../server/fake-assistant-provider";
import {
  addTables,
  longChat,
  longText,
  openPanelAgain,
  waitForEndOfLongText,
  waitInPage,
} from "../server/long-answer-steps";
import {
  describeLongFrames,
  longTaskSpansTaken,
  recordLongTasks,
  takeLongTasks,
} from "../server/long-task-steps";
import { expect, test } from "../server/server-fixture";
import { describeKeptMemory, traceCollections, withMachineSpeed } from "./garbage-collections";

const { assistant: budget } = JSON.parse(
  readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
) as { assistant: { longestTaskMilliseconds: number; attempts: number } };

/** What the model does, a turn for each request; a measurement fills it before it asks. */
let turns: ModelTurn[] = [];
let provider: FakeAssistantProvider;

test.beforeEach(async ({ page }) => {
  turns = [];
  provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Nothing more." },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShopFromServer(page);
  await setAssistant(page.request, provider);
  await recordLongTasks(page);
  await openPanelAgain(page);
});
test.afterEach(() => provider.close());

/**
 * Measures until an attempt has no task that is too long, or no attempt is left. Each attempt has the page
 * loaded anew by `prepare`, so that none pays for the garbage of the one before. With
 * `namesCollections` the log also has the garbage collections in each long task (#1485).
 */
async function expectNoLongTask(
  page: Page,
  testInfo: TestInfo,
  what: string,
  prepare: (page: Page) => Promise<void>,
  measure: (page: Page) => Promise<void>,
  { namesCollections = false }: { namesCollections?: boolean } = {},
): Promise<void> {
  const lines: string[] = [];
  let longest = Infinity;
  for (
    let attempt = 1;
    attempt <= budget.attempts && longest > budget.longestTaskMilliseconds;
    attempt += 1
  ) {
    await prepare(page);
    // What the attempt before left behind is collected now, and not in the middle of this one.
    await page.requestGC();
    const keptBefore = namesCollections ? [await describeKeptMemory(page)] : [];
    const collectionTrace = namesCollections ? await traceCollections(page) : undefined;
    await takeLongTasks(page);
    await measure(page);
    const longTasks = await takeLongTasks(page);
    const longFrames = await describeLongFrames(page);
    const collections = (await collectionTrace?.stop(await longTaskSpansTaken(page))) ?? [];
    const keptAfter = namesCollections ? [await describeKeptMemory(page)] : [];
    longest = Math.max(0, ...longTasks);
    lines.push(
      `${what}, attempt ${attempt}, tasks over 50 ms: ${longTasks.join(", ") || "none"}`,
      ...[...keptBefore, ...collections, ...keptAfter, ...longFrames.slice(0, 8)].map(
        (line) => `  ${line}`,
      ),
    );
  }
  const summary = lines.join("\n");
  console.log(summary);
  await testInfo.attach("long-tasks", { body: summary, contentType: "text/plain" });
  expect(longest, summary).toBeLessThanOrEqual(budget.longestTaskMilliseconds);
}

const suggestionCounts = (page: Page) => lastAnswer(page).locator("[data-suggestion-counts]");

/** An empty chat on a page that was just loaded. */
async function startNewChat(page: Page): Promise<void> {
  await askAssistant(page, "/new");
  await expect(assistantPanel(page).locator("[data-chat-empty]")).toBeVisible();
  await page.reload();
  await expect(assistantField(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
}

async function readLongText(page: Page): Promise<void> {
  turns = [{ pieces: longText().match(/[^]{1,16}/g)! }];
  await askAssistant(page, "Explain every table.");
  await waitInPage(page, {
    selector: "[data-assistant-announcement]",
    value: "The answer is finished.",
  });
  // What is still drawn then is a part of it.
  await waitForEndOfLongText(page);
}

test(`AI-03.4 200 tables in ten parts make no main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  await expectNoLongTask(page, testInfo, "200 tables in ten parts", startNewChat, async () => {
    turns = [
      ...Array.from({ length: 10 }, (_, part) => suggest(addTables(part * 20, 20))),
      { text: "That is the hospital." },
    ];
    await askAssistant(page, "Make a schema for a whole hospital.");
    await expect(suggestionCounts(page)).toHaveText(/^200 tables added/, { timeout: 60_000 });
  });
});

test(`AI-03.5 two Continues after 300 tables make no main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  await expectNoLongTask(
    page,
    testInfo,
    "Two Continues after 300 tables",
    startNewChat,
    async () => {
      turns = [
        { ...suggest(addTables(0, 300)), isCutOff: true },
        { ...suggest(addTables(300, 50)), isCutOff: true },
        suggest(addTables(350, 1)),
        { text: "That is the hospital." },
      ];
      await askAssistant(page, "Make a schema for a whole hospital.");
      for (const tableCount of [300, 350]) {
        await expect(suggestionCounts(page)).toHaveText(new RegExp(`^${tableCount} tables added`), {
          timeout: 60_000,
        });
        await assistantButton(page, "Continue").click();
      }
      await expect(suggestionCounts(page)).toHaveText(/^351 tables added/, { timeout: 60_000 });
    },
  );
});

test(`AI-03.4 a text of 128,000 tokens makes no main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(300_000);
  const what = "A text of 128,000 tokens";
  await withMachineSpeed(browser, what, () =>
    expectNoLongTask(page, testInfo, what, startNewChat, readLongText, { namesCollections: true }),
  );
});

/** Has the long chat kept, on a page that was just loaded, with the panel closed. */
async function keepLongChat(page: Page): Promise<void> {
  if ((await assistantPanel(page).locator('[data-chat-message="person"]').count()) < 100) {
    await askAssistant(page, "How many tables are there?");
    await expectKeptChat(page, "Nothing more.");
    await replaceKeptChat(page, longChat());
  }
  await issuesTab(page).click();
  await page.reload();
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  await expect(assistantPanel(page)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
}

const issuesTab = (page: Page) => rightPanel(page).getByRole("tab", { name: /^Issues/ });

async function openLongChat(page: Page): Promise<void> {
  await assistantTab(page).click();
  await assistantPanel(page).waitFor();
  await waitInPage(page, {
    selector: '[data-assistant-panel] > [role="group"]',
    attribute: "aria-busy",
    value: "false",
  });
}

test(`AI-09.1 a kept chat of 200 long messages opens without a main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
  page,
}, testInfo) => {
  test.setTimeout(300_000);
  await expectNoLongTask(page, testInfo, "A kept chat of 200 messages", keepLongChat, openLongChat);
});

// Fails nothing: a trace slows the page, so it is made apart, and says what the longest tasks are made of.
test("what the longest tasks of a long text and of a kept chat do, for the log", async ({
  page,
  browser,
}) => {
  test.setTimeout(400_000);
  for (const [what, prepare, run] of [
    ["A text of 128,000 tokens", startNewChat, readLongText],
    ["A kept chat of 200 messages", keepLongChat, openLongChat],
  ] as const) {
    await prepare(page);
    await browser.startTracing(page, {
      categories: [
        "toplevel",
        "devtools.timeline",
        "blink.gc",
        "disabled-by-default-v8.gc",
        "disabled-by-default-devtools.timeline.invalidationTracking",
      ],
    });
    await run(page);
    const { traceEvents } = JSON.parse((await browser.stopTracing()).toString("utf8")) as {
      traceEvents: TraceEvent[];
    };
    const lines = [...longestTasksOf(traceEvents), ...describeRestyling(traceEvents)];
    console.log(`${what}, traced, its longest tasks:\n  ${lines.join("\n  ")}`);
  }
});

type TraceEvent = {
  name: string;
  ts: number;
  dur?: number;
  pid: number;
  tid: number;
  args?: {
    name?: string;
    elementCount?: number;
    data?: { reason?: string; extraData?: string; nodeName?: string };
  };
};

/** How many elements get their style again each time, and what for, the most frequent first. */
function describeRestyling(events: readonly TraceEvent[]): string[] {
  const elementCounts = events
    .filter(({ name, args }) => name === "UpdateLayoutTree" && args?.elementCount !== undefined)
    .map(({ args }) => args!.elementCount!)
    .toSorted((first, second) => first - second);
  const reasons = new Map<string, number>();
  for (const { name, args } of events) {
    if (/^(?:StyleRecalcInvalidationTracking|StyleInvalidatorInvalidationTracking)$/.test(name)) {
      const { reason = "", extraData = "", nodeName = "" } = args?.data ?? {};
      const key = `${reason} ${extraData} on ${nodeName.slice(0, 60)}`;
      reasons.set(key, (reasons.get(key) ?? 0) + 1);
    }
  }
  const middle = elementCounts[Math.floor(elementCounts.length / 2)] ?? 0;
  return [
    `restyled ${elementCounts.length} times, ${middle} elements in the middle, ${elementCounts.at(-1) ?? 0} at most`,
    ...[...reasons]
      .toSorted((first, second) => second[1] - first[1])
      .slice(0, 14)
      .map(([reason, count]) => `${count} times ${reason}`),
  ];
}

/** The eight longest tasks of the page's main thread, each with the longest kinds of work in it. */
function longestTasksOf(events: readonly TraceEvent[]): string[] {
  const threadOf = ({ pid, tid }: TraceEvent) => `${pid} ${tid}`;
  const mainThreads = new Set(
    events
      .filter(({ name, args }) => name === "thread_name" && args?.name === "CrRendererMain")
      .map(threadOf),
  );
  const ofMainThreads = events.filter(
    (event) => event.dur !== undefined && mainThreads.has(threadOf(event)),
  );
  return ofMainThreads
    .filter(({ name }) => name === "RunTask" || name === "ThreadControllerImpl::RunTask")
    .toSorted((first, second) => second.dur! - first.dur!)
    .slice(0, 8)
    .map((task) => {
      const durations = new Map<string, number>();
      for (const event of ofMainThreads) {
        const isInTask =
          event !== task &&
          threadOf(event) === threadOf(task) &&
          event.ts >= task.ts &&
          event.ts + event.dur! <= task.ts + task.dur!;
        if (isInTask) {
          durations.set(event.name, (durations.get(event.name) ?? 0) + event.dur! / 1000);
        }
      }
      const work = [...durations]
        .toSorted((first, second) => second[1] - first[1])
        .slice(0, 9)
        .map(([name, milliseconds]) => `${name} ${milliseconds.toFixed(0)}`);
      return `${(task.dur! / 1000).toFixed(0)} ms: ${work.join(", ")}`;
    });
}
