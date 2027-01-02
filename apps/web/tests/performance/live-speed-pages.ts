// Shared steps of the live editing speed tests (RT-01.2, RT-01.9, RT-02.7): a large diagram in a team
// that a page has open against the real binary, changes for it, and the page's long tasks meanwhile.
import { readFileSync } from "node:fs";

import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { generateDiagram, waitForCanvas } from "../e2e/canvas-diagrams";
import { codeText, pasteCode, putCursorBehind, showView } from "../e2e/code-mode-pages";
import { member, openSignUpThroughApi, setUpThroughApi } from "../server/account-steps";
import { pageInAnotherBrowser } from "../server/diagram-steps";
import { expect } from "../server/server-fixture";
import { createTeam, joinTeam, signUpInPage } from "../server/team-steps";
import {
  cellHeight,
  cellWidth,
  describeLongFrameScripts,
  type FrameReport,
  gridColumns,
  saveViewAt,
} from "./canvas-speed-pages";
import { generateLargeDbml } from "./large-dbml";

type LiveBudget = {
  tableCount: number;
  milliseconds: number;
  roundsPerAttempt: number;
  manyTablesCount: number;
  changesPerSecond: number;
  longestTaskMilliseconds: number;
  attempts: number;
};

export const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { live: LiveBudget }
).live;

export type GeneratedTable = { id: string; name: string; columns: { id: string; name: string }[] };
export type OpenDiagram = { id: string; teamId: string; tables: GeneratedTable[]; adaPage: Page };
export type Operation = { op: string } & Record<string, unknown>;

/** The id of an object that a test adds, by its kind and its number. */
export const addedId = (kind: "table" | "column", number: number) =>
  `00000000-0000-7000-8${kind === "table" ? "0aa" : "0ab"}-${number.toString(16).padStart(12, "0")}`;

/** Where the generated table with this number stands. */
export const placeOf = (tableNumber: number) => ({
  x: (tableNumber % gridColumns) * cellWidth,
  y: Math.floor(tableNumber / gridColumns) * cellHeight,
});

/** The number of a table in the middle of the diagram, which the view is saved at. */
export const middleTable = (tableCount: number) =>
  Math.floor(Math.ceil(tableCount / gridColumns) / 2) * gridColumns + Math.floor(gridColumns / 2);

/** Opens the diagram, and waits until the server tells the page every change. */
export async function openLive(page: Page, diagramId: string): Promise<void> {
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
export async function openLargeDiagram(
  { page, request, browser }: { page: Page; request: APIRequestContext; browser: Browser },
  origin: string,
  tableCount: number,
  zoom = 1,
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
  await saveViewAt(page, id, tableCount, zoom);
  await openLive(page, id);
  const adaPage = await pageInAnotherBrowser(browser, origin);
  const { schema } = JSON.parse(text) as { schema: { tables: GeneratedTable[] } };
  return { id, teamId, tables: schema.tables, adaPage };
}

/** Opens the diagram in the page and makes its code the large text of CM-03.6, stored on the server. */
export async function openLargeText(
  page: Page,
  diagramId: string,
  tableCount: number,
): Promise<void> {
  await page.goto(`/d/${diagramId}`);
  await showView(page, "Split");
  await expect(codeText(page)).not.toHaveAttribute("aria-readonly", "true");
  await putCursorBehind(page, null);
  await pasteCode(page, `\n\n${generateLargeDbml(tableCount)}`);
  await expect(page.getByTestId("status-bar")).toContainText(`${tableCount + 1} tables`, {
    timeout: 60_000,
  });
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /, { timeout: 60_000 });
}

/** One change after the other, in the view and out of it: moves, renames and new tables. */
export function makeChanges(
  tables: GeneratedTable[],
  count: number,
  firstNumber: number,
): Operation[] {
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
export function sendChanges(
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
export async function openWithoutApp(adaPage: Page): Promise<string> {
  const health = await adaPage.goto("/api/health");
  return ((await health!.json()) as { version: string }).version;
}

type RecorderWindow = { canvasFrameRecorder: { start: () => void; stop: () => FrameReport } };

/** Records the page's frames and long tasks while something else happens. */
export async function recordWhile(
  page: Page,
  doSomething: () => Promise<void>,
): Promise<FrameReport> {
  await page.evaluate(() => (window as unknown as RecorderWindow).canvasFrameRecorder.start());
  await doSomething();
  return page.evaluate(() => (window as unknown as RecorderWindow).canvasFrameRecorder.stop());
}

export const describeReport = (name: string, report: FrameReport) =>
  `${name}: longest task ${report.longestTaskMilliseconds.toFixed(0)} ms, longest frame ${report.longestFrameMilliseconds.toFixed(0)} ms, ${(report.droppedFrameShare * 100).toFixed(1)}% dropped, ${report.frameCount} frames${describeLongFrameScripts(report)}`;
