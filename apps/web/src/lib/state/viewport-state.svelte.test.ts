// ViewportState's fit to view: the whole box with the design preview's margins (40 px across, 64
// px down), between its 45% and 100%, centred 24 diagram units high as it centres (CV-17.1).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { lowestFitZoom, ViewportState, type Viewport } from "./viewport-state.svelte.ts";

/** A 1000 by 800 canvas whose driver records where each fit sends the view. */
function fittedView() {
  const viewport = new ViewportState("fit-to-view");
  const moves: Viewport[] = [];
  viewport.attach({ setViewport: (move) => moves.push(move), isLargeDiagram: () => false });
  viewport.resize(1000, 800);
  return { viewport, moves };
}

test("VH-08.2 a view that is not saved starts where it is told, or nowhere", () => {
  const startView = { x: 10, y: -20, zoom: 0.5 };
  expect(new ViewportState(null, startView).restore()).toEqual(startView);
  expect(new ViewportState(null).restore()).toBeNull();
});

describe("fit to view", () => {
  test("CV-17.1 a wide diagram that fits above 45% leaves 40 px on each side, centred", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: 100, y: 200, w: 1808, h: 400 }, true);
    const move = moves.at(-1)!;
    expect(move.zoom).toBeCloseTo((1000 - 80) / 1808, 5);
    expect(move.x + (100 + 1808 / 2) * move.zoom).toBeCloseTo(500, 5);
    expect(move.y + (200 + 400 / 2 + 24) * move.zoom).toBeCloseTo(400, 5);
  });

  test("CV-17.1 a tall diagram that fits above 45% leaves 64 px above and below", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: 0, y: -300, w: 400, h: 1344 }, true);
    const move = moves.at(-1)!;
    expect(move.zoom).toBeCloseTo((800 - 128) / 1344, 5);
    expect(move.x + (400 / 2) * move.zoom).toBeCloseTo(500, 5);
    expect(move.y + (-300 + 1344 / 2 + 24) * move.zoom).toBeCloseTo(400, 5);
  });

  test("CV-17.1 a larger diagram stops at 45%, as in the design preview, centred", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: -500, y: 0, w: 9000, h: 6000 }, true);
    const move = moves.at(-1)!;
    expect(lowestFitZoom).toBe(0.45);
    expect(move.zoom).toBe(0.45);
    expect(move.x + (-500 + 9000 / 2) * move.zoom).toBeCloseTo(500, 5);
    expect(move.y + (6000 / 2 + 24) * move.zoom).toBeCloseTo(400, 5);
  });

  test("TP-01.2 a template's diagram opens whole below 45%, and fit to view still stops there", () => {
    const { viewport, moves } = fittedView();
    const wideBox = { x: 0, y: 0, w: 3680, h: 1000 };
    viewport.openOn(wideBox);
    expect(moves.at(-1)!.zoom).toBe(lowestFitZoom);

    viewport.opensWhole = true;
    viewport.openOn(wideBox);
    expect(moves.at(-1)!.zoom).toBeCloseTo((1000 - 80) / 3680, 5);
    viewport.fitTo(wideBox);
    expect(moves.at(-1)!.zoom).toBe(lowestFitZoom);
  });

  test("CV-17.1 a small diagram is not zoomed in past 100%", () => {
    const { viewport, moves } = fittedView();
    viewport.fitTo({ x: 0, y: 0, w: 200, h: 100 }, true);
    expect(moves.at(-1)!.zoom).toBe(1);
  });
});

describe("a box in the middle of the view", () => {
  /** A 1000 by 800 canvas at 0, 0, with how long each move takes. */
  function viewWithDurations(isLargeDiagram: boolean) {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    const viewport = new ViewportState(null);
    const durations: number[] = [];
    viewport.attach({
      setViewport: (_move, duration) => durations.push(duration),
      isLargeDiagram: () => isLargeDiagram,
    });
    viewport.resize(1000, 800);
    return { viewport, durations };
  }
  afterEach(() => vi.unstubAllGlobals());

  test("CM-07.2 the view glides to a box up to two screens away in a large diagram", () => {
    const { viewport, durations } = viewWithDurations(true);
    viewport.centerOn({ x: 2300, y: 300, w: 200, h: 100 });
    expect(durations).toEqual([180]);
  });

  test("CM-07.2 the view glides to a box at any distance in a small diagram", () => {
    const { viewport, durations } = viewWithDurations(false);
    viewport.centerOn({ x: 9000, y: 300, w: 200, h: 100 });
    viewport.centerOn({ x: 300, y: 9000, w: 200, h: 100 });
    expect(durations).toEqual([180, 180]);
  });

  test("CM-03.6 the view goes at once to a box further away in a large diagram", () => {
    const { viewport, durations } = viewWithDurations(true);
    viewport.centerOn({ x: 9000, y: 300, w: 200, h: 100 });
    viewport.centerOn({ x: 300, y: 9000, w: 200, h: 100 });
    expect(durations).toEqual([0, 0]);
  });

  test("RT-08.2 a followed area is shown whole, in the middle and as large as it fits", () => {
    const viewport = new ViewportState(null);
    const moves: Viewport[] = [];
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    viewport.attach({ setViewport: (move) => moves.push(move), isLargeDiagram: () => false });
    viewport.resize(1000, 800);
    // As wide as the canvas at 50%, and less high.
    viewport.followArea({ x: 100, y: 200, w: 2000, h: 1000 });
    expect(moves).toEqual([{ x: 500 - 1100 * 0.5, y: 400 - 700 * 0.5, zoom: 0.5 }]);
    viewport.followArea({ x: 0, y: 0, w: 10, h: 10 });
    expect(moves.at(-1)!.zoom).toBe(2);
  });
});

describe("following somebody's view", () => {
  const storedValues = new Map<string, string>();
  const stored = () => JSON.parse(storedValues.get("dbtablesketch.viewport.shop") ?? "null");
  beforeEach(() => {
    vi.useFakeTimers();
    storedValues.clear();
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storedValues.get(key) ?? null,
      setItem: (key: string, value: string) => storedValues.set(key, value),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const ownView = { x: 10, y: 20, zoom: 0.5 };
  const driver = (viewport: ViewportState) => ({
    // The canvas reports each move that it is told to make.
    setViewport: (move: Viewport) => viewport.update(move),
    isLargeDiagram: () => false,
  });

  /** A canvas at the person's own view, which is not saved yet. */
  function ownCanvas() {
    const viewport = new ViewportState("shop");
    viewport.attach(driver(viewport));
    viewport.resize(1000, 800);
    viewport.update(ownView);
    return viewport;
  }

  test("RT-08.7 one's own last view stays the saved one, also after Stop and without a canvas", () => {
    const viewport = ownCanvas();
    viewport.startFollowing(() => undefined);
    expect(stored()).toEqual(ownView);
    viewport.followArea({ x: 100, y: 0, w: 500, h: 400 });
    expect(viewport.zoom).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(stored()).toEqual(ownView);
    viewport.attach(null);
    expect(stored()).toEqual(ownView);

    // A canvas that comes back while following is where the followed one was.
    expect(viewport.restore()).toEqual({ x: -200, y: 0, zoom: 2 });
    viewport.attach(driver(viewport));
    viewport.followArea({ x: 300, y: 0, w: 500, h: 400 });
    viewport.stopFollowing();
    viewport.update({ x: -590, y: 0, zoom: 2 });
    vi.advanceTimersByTime(1000);
    viewport.attach(null);
    expect(stored()).toEqual(ownView);
    expect(viewport.restore()).toEqual(ownView);
  });

  test("RT-08.7 a glide that following cuts short is saved where it was going", () => {
    const viewport = ownCanvas();
    viewport.attach({ setViewport: () => undefined, isLargeDiagram: () => false });
    viewport.centerOn({ x: 0, y: 0, w: 100, h: 100 });
    viewport.startFollowing(() => undefined);
    expect(stored()).toEqual({ x: 475, y: 375, zoom: 0.5 });
  });

  test("RT-08.7 a move of one's own is saved again", () => {
    const viewport = ownCanvas();
    viewport.startFollowing(() => undefined);
    viewport.followArea({ x: 100, y: 0, w: 500, h: 400 });
    viewport.noteOwnMove();
    viewport.update({ x: -150, y: 5, zoom: 2 });
    vi.advanceTimersByTime(1000);
    expect(stored()).toEqual({ x: -150, y: 5, zoom: 2 });
  });

  test("RT-08.3 each way to move the canvas oneself ends following, once", () => {
    const box = { x: 0, y: 0, w: 100, h: 100 };
    const ways: ((viewport: ViewportState) => void)[] = [
      (viewport) => viewport.zoomIn(),
      (viewport) => viewport.zoomOut(),
      (viewport) => viewport.zoomTo(1),
      (viewport) => viewport.fitTo(box),
      (viewport) => viewport.centerOn(box),
      (viewport) => viewport.showArea(box),
      (viewport) => viewport.jumpTo(5, 5),
      (viewport) => viewport.noteOwnMove(),
    ];
    for (const move of ways) {
      const viewport = ownCanvas();
      const onEnded = vi.fn();
      viewport.startFollowing(onEnded);
      // Not at the largest zoom, where zooming in moves nothing.
      viewport.followArea({ x: 100, y: 0, w: 1000, h: 800 });
      expect(onEnded).not.toHaveBeenCalled();
      move(viewport);
      move(viewport);
      expect(onEnded).toHaveBeenCalledOnce();
      expect(viewport.isFollowing).toBe(false);
    }
  });

  test("RT-08.3 Escape ends following and says whether there was any", () => {
    const viewport = ownCanvas();
    expect(viewport.endFollowing()).toBe(false);
    const onEnded = vi.fn();
    viewport.startFollowing(onEnded);
    expect(viewport.endFollowing()).toBe(true);
    expect(onEnded).toHaveBeenCalledOnce();
  });

  test("RT-08.2 an area without a size, or a canvas without one, moves nothing", () => {
    const viewport = ownCanvas();
    viewport.followArea({ x: 0, y: 0, w: 0, h: 0 });
    expect(viewport.x).toBe(ownView.x);
    viewport.resize(0, 0);
    viewport.followArea({ x: 0, y: 0, w: 10, h: 10 });
    expect(viewport.x).toBe(ownView.x);
  });
});
