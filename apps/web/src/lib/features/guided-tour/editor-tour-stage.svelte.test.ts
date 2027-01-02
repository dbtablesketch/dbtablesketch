// What a step opens in the real editor, and that leaving it puts everything back (NV-10.4). The places on
// the page are tests/e2e/guided-tour-steps.spec.ts's.
import type { IndexEntry } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import { LayoutState } from "#lib/state/layout-state.svelte.ts";
import { SelectionState } from "#lib/state/selection-state.svelte.ts";
import { ViewportState, type Viewport } from "#lib/state/viewport-state.svelte.ts";
import type { RememberedValues } from "#lib/storage/remembered-values.ts";

import { createEditorTourStage } from "./editor-tour-stage.ts";

const tableEntry = (name: string, x: number) =>
  ({ id: `${name}-id`, kind: "table", name, x, y: 0, w: 250, h: 200 }) as IndexEntry;

const startView: Viewport = { x: 30, y: -40, zoom: 0.5 };

/** An editor on a window of this width, whose canvas is at `startView`. */
function openEditor(
  windowWidth: number,
  tables = ["customers", "orders", "payments"],
  rememberedValues: RememberedValues | null = null,
) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: windowWidth >= Number(/min-width: (\d+)px/.exec(query)?.[1]),
  }));
  const layout = new LayoutState({ rememberedValues: null });
  layout.isLeftPanelOpen = windowWidth >= 768;
  layout.isRightPanelOpen = windowWidth >= 1024;
  const viewport = new ViewportState(rememberedValues && "online-shop", null, rememberedValues);
  viewport.attach({
    setViewport: (view) => viewport.update(view),
    isLargeDiagram: () => false,
  });
  viewport.resize(800, 600);
  viewport.update(startView);
  const index = new DiagramIndex();
  const entries = tables.map((name, position) => tableEntry(name, position * 420));
  index.entries = new Map(entries.map((entry) => [entry.id, entry]));
  const selection = new SelectionState();
  const stage = createEditorTourStage({ layout, selection, viewport, index });
  return { layout, viewport, index, selection, stage };
}

const panelsOf = ({
  view,
  leftPanelTab,
  isLeftPanelOpen,
  rightPanelTab,
  isRightPanelOpen,
}: LayoutState) => ({ view, leftPanelTab, isLeftPanelOpen, rightPanelTab, isRightPanelOpen });

const viewOf = ({ x, y, zoom }: ViewportState) => ({ x, y, zoom });

/** Longer than the canvas waits for its size. */
const waitForMoves = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => setTimeout(callback, 0));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each([360, 800, 1440])("in a window of %i px", (windowWidth) => {
  test("NV-10.4 every step puts the panels, the selection and the canvas back", async () => {
    const { layout, viewport, selection, stage } = openEditor(windowWidth);
    selection.selectColumn("payments-id", "amount-id");
    const panelsBefore = panelsOf(layout);
    for (const view of [
      "tables",
      "canvas",
      "relationship",
      "inspector",
      "code",
      "issues",
    ] as const) {
      await stage.show(view);
      stage.restore();
      await waitForMoves();
      expect(panelsOf(layout), view).toEqual(panelsBefore);
      expect(selection.selectedIds, view).toEqual(["payments-id"]);
      expect(selection.selectedColumnId, view).toBe("amount-id");
      expect(viewOf(viewport).x, view).toBeCloseTo(startView.x, 5);
      expect(viewOf(viewport).y, view).toBeCloseTo(startView.y, 5);
      expect(viewOf(viewport).zoom, view).toBeCloseTo(startView.zoom, 5);
    }
  });
});

test("NV-10.4 a step opens what it speaks of, without a panel over it on a phone", async () => {
  const { layout, selection, stage } = openEditor(360);
  await stage.show("tables");
  expect(layout.isLeftPanelOpen).toBe(true);
  expect(layout.leftPanelTab).toBe("tables");
  stage.restore();
  layout.isLeftPanelOpen = true;
  await stage.show("canvas");
  expect(layout.isLeftPanelOpen).toBe(false);
  stage.restore();
  await stage.show("inspector");
  expect(selection.selectedIds).toEqual(["orders-id"]);
  expect(layout.leftPanelTab).toBe("inspector");
  stage.restore();
  await stage.show("issues");
  expect(layout.isLeftPanelOpen).toBe(false);
  expect(layout.isRightPanelOpen).toBe(true);
});

test("NV-10.4 the relationship's two tables come into view", async () => {
  const { viewport, stage } = openEditor(1440);
  await stage.show("relationship");
  const shown = viewport.viewRect();
  expect(shown.x).toBeLessThan(0);
  expect(shown.x + shown.w).toBeGreaterThan(420 + 250);
});

test("NV-10.4 going quickly back and forth still ends where the canvas was", async () => {
  const { viewport, stage } = openEditor(1440);
  await stage.show("relationship");
  stage.restore();
  const showing = stage.show("relationship");
  await showing;
  expect(viewport.zoom).not.toBeCloseTo(startView.zoom, 5);
  stage.restore();
  await waitForMoves();
  expect(viewport.x).toBeCloseTo(startView.x, 5);
  expect(viewport.zoom).toBeCloseTo(startView.zoom, 5);
});

test("NV-10.4 the canvas goes back to its zoom when it hears of its size only after the step began", async () => {
  const { viewport, stage } = openEditor(360);
  viewport.resize(700, 540);
  const showing = stage.show("relationship");
  viewport.resize(800, 600);
  await showing;
  expect(viewport.zoom).not.toBeCloseTo(startView.zoom, 5);
  stage.restore();
  await waitForMoves();
  expect(viewOf(viewport)).toEqual(startView);
});

describe("a next step that takes the canvas away, as the code does on a phone", () => {
  const viewBefore = { x: -500, y: 20, zoom: 0.25 };

  /** An editor that remembers its view, on a canvas that glides: halfway after the first frame. */
  function openGlidingEditor() {
    const stored = new Map<string, string>();
    const editor = openEditor(360, undefined, {
      getItem: (name) => stored.get(name) ?? null,
      setItem: (name, value) => void stored.set(name, value),
      removeItem: (name) => void stored.delete(name),
    });
    const { viewport } = editor;
    viewport.attach({
      setViewport: (view, duration) => {
        if (duration === 0) {
          viewport.update(view);
          return;
        }
        viewport.update({
          x: (viewport.x + view.x) / 2,
          y: (viewport.y + view.y) / 2,
          zoom: (viewport.zoom + view.zoom) / 2,
        });
      },
      isLargeDiagram: () => false,
    });
    viewport.update(viewBefore);
    return editor;
  }

  test("NV-10.4 the canvas comes back where it was when it leaves right after the step", async () => {
    const { viewport, stage } = openGlidingEditor();
    await stage.show("relationship");
    expect(viewport.zoom).not.toBeCloseTo(viewBefore.zoom, 5);
    stage.restore();
    viewport.attach(null);
    await waitForMoves();
    expect(viewport.restore()).toEqual(viewBefore);
  });

  test("NV-10.4 the canvas comes back where it was when it leaves a little later", async () => {
    const { viewport, stage } = openGlidingEditor();
    await stage.show("relationship");
    stage.restore();
    await waitForMoves();
    viewport.attach(null);
    expect(viewport.restore()).toEqual(viewBefore);
  });

  test("NV-10.4 the canvas comes back where it was when it had left before the step ended", async () => {
    const { viewport, stage } = openGlidingEditor();
    await stage.show("relationship");
    viewport.attach(null);
    stage.restore();
    await waitForMoves();
    expect(viewport.restore()).toEqual(viewBefore);
  });
});

test("NV-10.4 a diagram whose tables were deleted has nothing to select or to move to", async () => {
  const { viewport, selection, stage, index } = openEditor(1440);
  selection.select("payments-id");
  await stage.show("inspector");
  index.entries = new Map();
  stage.restore();
  expect(selection.selectedIds).toEqual([]);
  await stage.show("relationship");
  expect(viewOf(viewport)).toEqual(startView);
  await stage.show("inspector");
  expect(selection.selectedIds).toEqual([]);
});
