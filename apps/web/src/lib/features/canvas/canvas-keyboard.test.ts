// The focus of a table that the canvas takes away and draws again (TH-04.2). There is no page here: a node is
// what the code reads of it. The keys in a browser are tests/e2e/canvas-keyboard.spec.ts's.
import type { IndexEntry } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { focusTable } from "./canvas-keyboard.ts";

class DrawnNode {
  isConnected = true;
  focus(): void {
    page.activeElement = this;
  }
}

const body = {};
const page: { body: object; activeElement: object } = { body, activeElement: body };
let drawn: DrawnNode | null = null;

const orders = { id: "orders", kind: "table", x: 0, y: 0, w: 100, h: 100 } as IndexEntry;
const focusOrders = () =>
  focusTable("orders", {
    root: { querySelector: () => drawn } as unknown as HTMLElement,
    tables: () => [orders],
    viewRect: () => ({ x: 0, y: 0, w: 500, h: 500 }),
    centerOn: () => undefined,
  });

/** The canvas takes the node out of the page, and the browser the focus with it. */
function takeAway(node: DrawnNode): void {
  node.isConnected = false;
  drawn = null;
  if (page.activeElement === node) {
    page.activeElement = body;
  }
}
const someFrames = () => new Promise((resolve) => setTimeout(resolve, 30));

beforeEach(() => {
  page.activeElement = body;
  drawn = new DrawnNode();
  vi.stubGlobal("document", page);
  vi.stubGlobal("CSS", { escape: (text: string) => text });
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => setTimeout(callback, 0));
});

afterEach(() => vi.unstubAllGlobals());

test("TH-04.2 a table that the view passes and draws again has the focus again", async () => {
  const first = drawn!;
  await focusOrders();
  expect(page.activeElement).toBe(first);
  takeAway(first);
  await someFrames();
  const second = new DrawnNode();
  drawn = second;
  await someFrames();
  expect(page.activeElement).toBe(second);
});

test("TH-04.2 a table that is drawn again does not take the focus from where it went meanwhile", async () => {
  const first = drawn!;
  await focusOrders();
  const field = {};
  page.activeElement = field;
  takeAway(first);
  drawn = new DrawnNode();
  await someFrames();
  expect(page.activeElement).toBe(field);
});
