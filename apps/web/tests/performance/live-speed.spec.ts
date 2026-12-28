// Live editing is fast (RT-01.2, RT-01.9; `live` in performance-budgets.json, PF-03.2), on the server
// build against the real binary: DBTABLESKETCH_BINARY, an optimized one in CI, which has the app in
// it. One person's change is timed from the operation in their core to the frame after the one that
// has it on the other's canvas. Then somebody else changes a large diagram ten times a second while
// the page is watched for long main-thread tasks. Either may be measured once more when it misses.
import { readFileSync } from "node:fs";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { generateDiagram, waitForCanvas } from "../e2e/canvas-diagrams";
import { codeText, putCursorBehind, showView } from "../e2e/code-mode-pages";
import { member, openSignUpThroughApi, setUpThroughApi } from "../server/account-steps";
import { pageInAnotherBrowser } from "../server/diagram-steps";
import { tableLine } from "../server/live-code-steps";
import { expect, test } from "../server/server-fixture";
import { createTeam, joinTeam, signUpInPage } from "../server/team-steps";
import {
  cellHeight,
  cellWidth,
  describeLongFrameScripts,
  type FrameReport,
  gridColumns,
  installFrameRecorder,
  measureRefresh,
  panInASquare,
  saveViewAt,
} from "./canvas-speed-pages";
import { installCoreRequests } from "./core-requests";

type LiveBudget = {
  tableCount: number;
  milliseconds: number;
  roundsPerAttempt: number;
  manyTablesCount: number;
  changesPerSecond: number;
  longestTaskMilliseconds: number;
  attempts: number;
};

const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { live: LiveBudget }
).live;

type GeneratedTable = { id: string; name: string; columns: { id: string; name: string }[] };
type OpenDiagram = { id: string; tables: GeneratedTable[]; adaPage: Page };
type Operation = { op: string } & Record<string, unknown>;

const viewport = { width: 1600, height: 1000 };

/** The id of an object that a test adds, by its kind and its number. */
const addedId = (kind: "table" | "column", number: number) =>
  `00000000-0000-7000-8${kind === "table" ? "0aa" : "0ab"}-${number.toString(16).padStart(12, "0")}`;

/** Where the generated table with this number stands. */
const placeOf = (tableNumber: number) => ({
  x: (tableNumber % gridColumns) * cellWidth,
  y: Math.floor(tableNumber / gridColumns) * cellHeight,
});

/** The number of a table in the middle of the diagram, which the view is saved at. */
const middleTable = (tableCount: number) =>
  Math.floor(Math.ceil(tableCount / gridColumns) / 2) * gridColumns + Math.floor(gridColumns / 2);

/** Opens the diagram, and waits until the server tells the page every change. */
async function openLive(page: Page, diagramId: string): Promise<void> {
  const joined = new Promise<void>((resolve) => {
    page.on("websocket", (socket) =>
      socket.on("framereceived", ({ payload }) => {
        if (String(payload).includes('"type":"joined"')) {
          resolve();
        }
      }),
    );
  });
  await page.goto(`/d/${diagramId}`);
  await waitForCanvas(page);
  await joined;
}

/**
 * Stores a diagram of this many tables in a team, whose member, Bea, has it open in the page at its
 * middle. Ada, who owns the team, is signed in on a page of her own.
 */
async function openLargeDiagram(
  { page, request, browser }: { page: Page; request: APIRequestContext; browser: Browser },
  origin: string,
  tableCount: number,
): Promise<OpenDiagram> {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const teamId = await createTeam(request, "Speed team");
  await signUpInPage(page, member);
  await joinTeam(request, page.request, teamId, { email: member.email, role: "member" });
  const { id, text } = generateDiagram(tableCount, {});
  const created = await request.post(`/api/diagrams?team_id=${teamId}`, {
    data: text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await saveViewAt(page, id, tableCount, 1);
  await openLive(page, id);
  const adaPage = await pageInAnotherBrowser(browser, origin);
  const { schema } = JSON.parse(text) as { schema: { tables: GeneratedTable[] } };
  return { id, tables: schema.tables, adaPage };
}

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

/** One change after the other, in the view and out of it: moves, renames and new tables. */
function makeChanges(tables: GeneratedTable[], count: number, firstNumber: number): Operation[] {
  const middle = middleTable(tables.length);
  return Array.from({ length: count }, (_, position) => {
    const number = firstNumber + position;
    // Every other change is far from what the page shows.
    const tableNumber =
      position % 2 === 0 ? middle - (position % 6) / 2 : (number * 37) % tables.length;
    const table = tables[tableNumber]!;
    const place = placeOf(tableNumber);
    switch (position % 5) {
      case 0:
      case 3:
        return {
          op: "layout.move",
          moves: [{ id: table.id, x: place.x + (number % 40), y: place.y + (number % 30) }],
        };
      case 1:
      case 4:
        return {
          op: "column.update",
          id: table.columns.at(-1)!.id,
          set: { name: `changed_${number}` },
        };
      default:
        return {
          op: "table.add",
          position: { x: place.x + 60, y: place.y + 150 },
          table: {
            id: addedId("table", number),
            name: `new_${number}`,
            columns: [{ id: addedId("column", number), name: "id" }],
          },
        };
    }
  });
}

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

type RecorderWindow = { canvasFrameRecorder: { start: () => void; stop: () => FrameReport } };

/** Records the page's frames and long tasks while something else happens. */
async function recordWhile(page: Page, doSomething: () => Promise<void>): Promise<FrameReport> {
  await page.evaluate(() => (window as unknown as RecorderWindow).canvasFrameRecorder.start());
  await doSomething();
  return page.evaluate(() => (window as unknown as RecorderWindow).canvasFrameRecorder.stop());
}

const describe = (name: string, report: FrameReport) =>
  `${name}: longest task ${report.longestTaskMilliseconds.toFixed(0)} ms, longest frame ${report.longestFrameMilliseconds.toFixed(0)} ms, ${(report.droppedFrameShare * 100).toFixed(1)}% dropped, ${report.frameCount} frames${describeLongFrameScripts(report)}`;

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
  console.log(describe("Panning alone", alone));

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
    console.log(describe("With changes, standing still", still));
    console.log(describe("With changes, panning", panning));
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
    `${describe("standing still", last.still)}; ${describe("panning", last.panning)}`,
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
  console.log(describe("Typing code alone", alone));
  const sending = sendChanges(
    adaPage,
    id,
    appVersion,
    makeChanges(tables, 6 * budget.changesPerSecond, 1),
    1,
  );
  await page.waitForTimeout(1000);
  const withChanges = await recordWhile(page, typeWords);
  console.log(describe("Typing code with changes", withChanges));
  await sending;
  await adaPage.context().close();
});
