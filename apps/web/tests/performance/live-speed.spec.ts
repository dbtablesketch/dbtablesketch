// Live editing is fast (RT-01.2, RT-01.9; `live` in performance-budgets.json, PF-03.2), on the server
// build against the real binary: DBTABLESKETCH_BINARY, an optimized one in CI, which has the app in
// it. One person's change is timed from the operation in their core to the frame after the one that
// has it on the other's canvas. Then somebody else changes a large diagram ten times a second while
// the page is watched for long main-thread tasks. Either may be measured once more when it misses.
import type { Operation as ReviewedOperation } from "@dbtablesketch/core-protocol";
import type { Page } from "@playwright/test";

import {
  changeReview,
  closeReview,
  expectReview,
  handOverChanges,
  reviewCounts,
} from "../e2e/change-review-pages";
import { codeText, putCursorBehind, showView } from "../e2e/code-mode-pages";
import { tableLine } from "../server/live-code-steps";
import { expect, test } from "../server/server-fixture";
import {
  type FrameReport,
  installFrameRecorder,
  measureRefresh,
  panInASquare,
  saveViewAt,
} from "./canvas-speed-pages";
import { installCoreRequests } from "./core-requests";
import {
  addedId,
  budget,
  describeReport,
  makeChanges,
  middleTable,
  openLargeDiagram,
  openLive,
  type Operation,
  placeOf,
  recordWhile,
} from "./live-speed-pages";

const viewport = { width: 1600, height: 1000 };

/** What a page has to show of one table before a change counts as seen. */
type Look = { tableId: string; text?: string; place?: { x: number; y: number } };
type WatchWindow = {
  watchFor: (look: Look) => void;
  /** When it was on the screen, on the computer's clock. */
  seenAt: Promise<number>;
};

/** Puts `window.watchFor`, which looks at the canvas in every frame. */
function installWatch(): void {
  const longestWaitMilliseconds = 10_000;
  const watchWindow = window as unknown as WatchWindow;
  const isShown = ({ tableId, text, place }: Look) => {
    const node = document.querySelector<HTMLElement>(`.svelte-flow__node[data-id="${tableId}"]`);
    return (
      node !== null &&
      (text === undefined || (node.textContent ?? "").includes(text)) &&
      (place === undefined ||
        node.style.transform.includes(`translate(${place.x}px, ${place.y}px)`))
    );
  };
  watchWindow.watchFor = (look) => {
    const startedAt = Date.now();
    watchWindow.seenAt = new Promise((resolve, reject) => {
      const lookAtFrame = () => {
        if (isShown(look)) {
          // This frame has it, so it is on the screen when the next one begins.
          requestAnimationFrame(() => resolve(Date.now()));
        } else if (Date.now() - startedAt > longestWaitMilliseconds) {
          reject(new Error(`not on the canvas: ${JSON.stringify(look)}`));
        } else {
          requestAnimationFrame(lookAtFrame);
        }
      };
      requestAnimationFrame(lookAtFrame);
    });
    // Asked for later; until then a failure is nobody's.
    watchWindow.seenAt.catch(() => undefined);
  };
}

/** The milliseconds from Ada's operation until Bea's screen has it. */
async function timeChange(
  adaPage: Page,
  beaPage: Page,
  operation: Operation,
  look: Look,
): Promise<number> {
  await beaPage.evaluate((awaited) => (window as unknown as WatchWindow).watchFor(awaited), look);
  const startedAt = await adaPage.evaluate(
    async (ops) => {
      const { askCore } = window as unknown as {
        askCore: (type: string, payload: object) => Promise<unknown>;
      };
      const operationAt = Date.now();
      await askCore("apply", { label: "Edit", merge_key: null, ops });
      return operationAt;
    },
    [operation],
  );
  const seenAt = await beaPage.evaluate(() => (window as unknown as WatchWindow).seenAt);
  return seenAt - startedAt;
}

const listTimes = (times: number[]) => times.map((time) => time.toFixed(0)).join(", ");

test(`RT-01.2 a table added, a column renamed and a table moved are on the other's canvas of ${budget.tableCount} tables within ${budget.milliseconds} ms`, async ({
  page,
  request,
  browser,
  server,
}, testInfo) => {
  test.setTimeout(240_000);
  await page.addInitScript(installWatch);
  const { id, tables, adaPage } = await openLargeDiagram(
    { page, request, browser },
    server.origin,
    budget.tableCount,
  );
  await adaPage.setViewportSize(viewport);
  await adaPage.addInitScript(installCoreRequests);
  await saveViewAt(adaPage, id, budget.tableCount, 1);
  await openLive(adaPage, id);

  const middle = middleTable(budget.tableCount);
  const renamedTable = tables[middle]!;
  // To the left, since the panel on the right hides where the next one stands.
  const movedTable = tables[middle - 1]!;
  const movedFrom = placeOf(middle - 1);
  const attempts: Record<"added" | "renamed" | "moved", number[]>[] = [];
  let round = 0;
  for (let attempt = 0; attempt < budget.attempts; attempt++) {
    const times = { added: [] as number[], renamed: [] as number[], moved: [] as number[] };
    for (let turn = 0; turn < budget.roundsPerAttempt; turn++) {
      round += 1;
      const tableId = addedId("table", round);
      const { x, y } = placeOf(middle);
      const add = {
        op: "table.add",
        position: { x: x + 20 * round, y: y - 150 },
        table: {
          id: tableId,
          name: `added_${round}`,
          columns: [{ id: addedId("column", round), name: "id" }],
        },
      };
      const columnName = `renamed_${round}`;
      const rename = {
        op: "column.update",
        id: renamedTable.columns.at(-1)!.id,
        set: { name: columnName },
      };
      const place = { x: movedFrom.x + 10 * (round % 5), y: movedFrom.y + 10 * (1 + (round % 7)) };
      const move = { op: "layout.move", moves: [{ id: movedTable.id, ...place }] };
      times.added.push(await timeChange(adaPage, page, add, { tableId, text: `added_${round}` }));
      times.renamed.push(
        await timeChange(adaPage, page, rename, { tableId: renamedTable.id, text: columnName }),
      );
      times.moved.push(await timeChange(adaPage, page, move, { tableId: movedTable.id, place }));
    }
    attempts.push(times);
    if (Math.max(...Object.values(times).flat()) <= budget.milliseconds) {
      break;
    }
  }
  const line = `From one person's operation to the other's screen, ${budget.tableCount} tables: ${attempts
    .map(
      ({ added, renamed, moved }) =>
        `added ${listTimes(added)} ms, renamed ${listTimes(renamed)} ms, moved ${listTimes(moved)} ms`,
    )
    .join("; then ")}`;
  console.log(line);
  await testInfo.attach("live-change-milliseconds", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  const slowest = Math.max(...Object.values(attempts.at(-1)!).flat());
  expect(slowest, line).toBeLessThanOrEqual(budget.milliseconds);
  await adaPage.context().close();
});

/**
 * Sends the changes over a live connection of the page's own, evenly spread, and resolves once the
 * server has confirmed all. The page needs an address of the server, but not the app, which would
 * take the computer's time from the page that is measured.
 */
function sendChanges(
  page: Page,
  diagramId: string,
  appVersion: string,
  changes: Operation[],
  firstNumber: number,
): Promise<void> {
  const batches = changes.map((operation, position) => ({
    type: "batch",
    batch_id: `0193b8a0-0000-7000-8000-${(firstNumber + position).toString(16).padStart(12, "0")}`,
    created_ids: [],
    operations: [operation],
  }));
  return page.evaluate(
    ({ path, version, messages, pauseMilliseconds }) =>
      new Promise<void>((resolve, reject) => {
        const socket = new WebSocket(`${location.origin.replace(/^http/, "ws")}${path}`);
        const waiting = new Set(messages.map((message) => message.batch_id));
        let revision = 1;
        let sentCount = 0;
        let timer: ReturnType<typeof setInterval> | undefined;
        const end = (finish: () => void) => {
          clearInterval(timer);
          finish();
          socket.close();
        };
        const sendNext = () => {
          const message = messages[sentCount];
          if (message === undefined) {
            clearInterval(timer);
            return;
          }
          sentCount += 1;
          socket.send(JSON.stringify({ ...message, base_revision: revision }));
        };
        socket.onopen = () =>
          socket.send(JSON.stringify({ type: "join", revision, app_version: version }));
        socket.onmessage = ({ data }) => {
          const message = JSON.parse(String(data)) as {
            type: string;
            revision?: number;
            batch_id?: string;
          };
          if (message.type === "joined") {
            revision = message.revision ?? revision;
            timer = setInterval(sendNext, pauseMilliseconds);
          } else if (message.type === "batch") {
            revision = Math.max(revision, message.revision ?? 0);
            waiting.delete(message.batch_id ?? "");
            if (waiting.size === 0) {
              end(resolve);
            }
          } else if (message.type === "refused" || message.type === "reload_needed") {
            end(() => reject(new Error(`the server answered ${String(data)}`)));
          }
        };
        socket.onclose = ({ code }) => end(() => reject(new Error(`closed with ${code}`)));
      }),
    {
      path: `/api/diagrams/${diagramId}/live`,
      version: appVersion,
      messages: batches,
      pauseMilliseconds: 1000 / budget.changesPerSecond,
    },
  );
}

/** Puts Ada's page at the server's address without the app, and tells the server's version. */
async function openWithoutApp(adaPage: Page): Promise<string> {
  const health = await adaPage.goto("/api/health");
  return ((await health!.json()) as { version: string }).version;
}

test(`RT-01.9 ${budget.changesPerSecond} changes a second from another person on ${budget.manyTablesCount} tables make no main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
  page,
  request,
  browser,
  server,
}, testInfo) => {
  test.setTimeout(300_000);
  await page.addInitScript(installFrameRecorder);
  const { id, tables, adaPage } = await openLargeDiagram(
    { page, request, browser },
    server.origin,
    budget.manyTablesCount,
  );
  const appVersion = await openWithoutApp(adaPage);
  await page.getByRole("button", { name: "Pan", exact: true }).click();
  await page.waitForTimeout(800);
  await measureRefresh(page);
  // The same pan with nobody else there, for the log.
  const alone = await panInASquare(page);
  console.log(describeReport("Panning alone", alone));

  // Longer than both measurements, so that changes come in until their end.
  const changeCount = 14 * budget.changesPerSecond;
  const attempts: { still: FrameReport; panning: FrameReport }[] = [];
  const isWithinBudget = ({ still, panning }: (typeof attempts)[number]) =>
    Math.max(still.longestTaskMilliseconds, panning.longestTaskMilliseconds) <=
    budget.longestTaskMilliseconds;
  while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
    const firstNumber = 1 + attempts.length * changeCount;
    const changes = makeChanges(tables, changeCount, firstNumber);
    let isSending = true;
    const sending = sendChanges(adaPage, id, appVersion, changes, firstNumber).finally(() => {
      isSending = false;
    });
    // Until the first change is on the canvas: the third one adds a table in the view.
    await expect(
      page.locator(`.svelte-flow__node[data-id="${addedId("table", firstNumber + 2)}"]`),
    ).toBeVisible();
    const still = await recordWhile(page, () => page.waitForTimeout(4000));
    const panning = await panInASquare(page);
    expect(isSending, "changes came in until the end").toBe(true);
    await sending;
    attempts.push({ still, panning });
    console.log(describeReport("With changes, standing still", still));
    console.log(describeReport("With changes, panning", panning));
  }
  // Every change is there.
  const addedCount =
    attempts.length *
    makeChanges(tables, changeCount, 1).filter(({ op }) => op === "table.add").length;
  await expect(page.getByTestId("status-bar")).toContainText(
    `${budget.manyTablesCount + addedCount} tables`,
  );
  await testInfo.attach("live-many-changes", {
    body: JSON.stringify({ alone, attempts }, null, 2),
    contentType: "application/json",
  });
  const last = attempts.at(-1)!;
  expect(
    isWithinBudget(last),
    `${describeReport("standing still", last.still)}; ${describeReport("panning", last.panning)}`,
  ).toBe(true);
  await adaPage.context().close();
});

// Fails nothing: no criterion says how long a key press may take while others change the diagram, and
// each of their changes goes into the text beside the canvas too.
test("the longest tasks of typing code while another person changes 2,000 tables, for the log", async ({
  page,
  request,
  browser,
  server,
}) => {
  test.setTimeout(240_000);
  await page.addInitScript(installFrameRecorder);
  const { id, tables, adaPage } = await openLargeDiagram(
    { page, request, browser },
    server.origin,
    budget.manyTablesCount,
  );
  const appVersion = await openWithoutApp(adaPage);
  await showView(page, "Split");
  await expect(codeText(page)).not.toHaveAttribute("aria-readonly", "true");
  await putCursorBehind(page, await tableLine(page, tables[middleTable(tables.length)]!.name));
  // The first reading of the text, and the canvas on its way to the table, end before.
  await page.waitForTimeout(3000);
  await measureRefresh(page);
  const typeWords = () =>
    page.keyboard.type(" // some words that a person types here", { delay: 60 });
  const alone = await recordWhile(page, typeWords);
  console.log(describeReport("Typing code alone", alone));
  const sending = sendChanges(
    adaPage,
    id,
    appVersion,
    makeChanges(tables, 6 * budget.changesPerSecond, 1),
    1,
  );
  await page.waitForTimeout(1000);
  const withChanges = await recordWhile(page, typeWords);
  console.log(describeReport("Typing code with changes", withChanges));
  await sending;
  await adaPage.context().close();
});

// Fails nothing yet: PR-03.7 is `proposals-panel`'s, which starts with these numbers.
test("the longest tasks of a review of 200 changed tables of 2,000 while it opens and while another person changes the diagram, for the log", async ({
  page,
  request,
  browser,
  server,
}) => {
  test.setTimeout(240_000);
  await page.addInitScript(installFrameRecorder);
  const { id, tables, adaPage } = await openLargeDiagram(
    { page, request, browser },
    server.origin,
    budget.manyTablesCount,
  );
  const appVersion = await openWithoutApp(adaPage);
  await page.waitForTimeout(3000);
  await measureRefresh(page);
  const touchedCount = 200;
  const reviewRequest = {
    title: "Rename the last columns",
    operations: tables
      .filter((_, tableNumber) => tableNumber % (tables.length / touchedCount) === 0)
      .map((table): ReviewedOperation => ({
        op: "column.update",
        id: table.columns.at(-1)!.id,
        set: { name: "reviewed" },
      })),
    undoLabel: "Rename the last columns",
  };
  // The second opening has the review's code and a warmed up page.
  for (const opening of ["first", "second"]) {
    if (opening === "second") {
      await closeReview(page).click();
      await expect(changeReview(page)).toHaveCount(0);
      await page.waitForTimeout(1000);
    }
    let openedAfter = 0;
    const report = await recordWhile(page, async () => {
      const startedAt = Date.now();
      await handOverChanges(page, reviewRequest);
      await expectReview(page, reviewRequest.title);
      openedAfter = Date.now() - startedAt;
      await page.waitForTimeout(1000);
    });
    console.log(
      describeReport(`Opening a review, the ${opening} time (${openedAfter} ms)`, report),
    );
  }
  await expect(reviewCounts(page)).toContainText(`${touchedCount} changed`);
  const sending = sendChanges(
    adaPage,
    id,
    appVersion,
    makeChanges(tables, 8 * budget.changesPerSecond, 1),
    1,
  );
  await page.waitForTimeout(1500);
  const following = await recordWhile(page, () => page.waitForTimeout(5000));
  console.log(describeReport("An open review with changes", following));
  await sending;
  await adaPage.context().close();
});
