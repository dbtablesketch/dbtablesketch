import { describe, expect, test } from "vitest";

import {
  farPixels,
  marginPixels,
  MountAhead,
  type MovingView,
  reachPixels,
  turnPixels,
} from "./mount-ahead.ts";

const view: MovingView = { x: 0, y: 0, zoom: 1, width: 1600, height: 1000 };
/** The view after it went this many pixels to the right and down: the diagram goes the other way. */
const movedBy = (right: number, down = 0, from = view): MovingView => ({
  ...from,
  x: from.x - right,
  y: from.y - down,
});
const margins = {
  left: marginPixels,
  right: marginPixels,
  top: marginPixels,
  bottom: marginPixels,
};
/** This many that wait some 100 pixels off, the last of them nearest, a pixel apart. */
const waitingOnes = (count: number) =>
  Array.from({ length: count }, (_, number) => ({
    id: `${number}`,
    isInView: false,
    side: "right" as const,
    distance: 90 + count - number,
  }));

function startedPan(zoom = 1, pixels = 20) {
  const start = { ...view, zoom };
  const mountAhead = new MountAhead();
  mountAhead.begin(start);
  return { mountAhead, step: mountAhead.begin(movedBy(pixels, 0, start))! };
}

describe("PF-01.5 tables and lines come in a few at a time", () => {
  test("PF-01.5 the side the view moves to is near further out than the others", () => {
    expect(startedPan().step.reach).toEqual({ ...margins, right: reachPixels });
    const mountAhead = new MountAhead();
    mountAhead.begin(view);
    expect(mountAhead.begin(movedBy(-20, 20))!.reach).toEqual({
      ...margins,
      left: reachPixels,
      bottom: reachPixels,
    });
  });

  test("PF-01.5 a step puts the nearest table on the page at 100%, and more of them further out", () => {
    const addedAt = (zoom: number) => [
      ...startedPan(zoom, 3).step.choose(waitingOnes(30), []).added,
    ];
    expect(addedAt(1)).toEqual(["29"]);
    expect(addedAt(0.35)).toEqual(["29", "28", "27"]);
    expect(addedAt(0.15)).toHaveLength(8);
  });

  test("PF-01.5 what is in view is on the page however many there are, and then nothing else comes", () => {
    const inView = waitingOnes(10).map((one) => ({
      ...one,
      id: `in view ${one.id}`,
      isInView: true,
    }));
    const { added } = startedPan().step.choose([...waitingOnes(5), ...inView], []);
    expect([...added]).toEqual(inView.map(({ id }) => id));
  });

  test("PF-01.5 the side the view moves to goes before one that is nearer", () => {
    const above = { id: "above", isInView: false, side: "top" as const, distance: 0.5 };
    const { choose } = startedPan(0.35).step;
    expect([...choose([above, ...waitingOnes(2)], []).added]).toEqual(["1", "0", "above"]);
  });

  test("PF-01.5 what the view left goes a few at a time, and all that is far off at once", () => {
    const { choose } = startedPan(0.35).step;
    const near = waitingOnes(4);
    expect([...choose([], near).removed]).toEqual(["0", "1", "2"]);
    const far = waitingOnes(20).map((one) => ({
      ...one,
      id: `far ${one.id}`,
      distance: farPixels + one.distance,
    }));
    expect([...choose([], [...near, ...far]).removed]).toHaveLength(23);
  });

  test("PF-01.5 a pan of 500 tables at 35% brings in three at most with a step, and a few more where it began beside a column", () => {
    const zoom = 0.35;
    const tables = Array.from({ length: 500 }, (_, number) => ({
      id: `${number}`,
      left: (number % 25) * 360,
      top: Math.floor(number / 25) * 220,
    }));
    const isIn = (table: (typeof tables)[number], at: MovingView, reach = 0) => {
      const x = table.left * zoom + at.x;
      const y = table.top * zoom + at.y;
      return x < at.width + reach && x + 240 * zoom > 0 && y < at.height && y + 150 * zoom > 0;
    };
    const mountAhead = new MountAhead();
    let at: MovingView = { ...view, zoom };
    mountAhead.begin(at);
    let mounted = new Set(tables.filter((table) => isIn(table, at)).map(({ id }) => id));
    const addedCounts: number[] = [];
    let mostInColumn = 0;
    // 12.5 pixels a frame, as in the speed test (canvas-speed-pages.ts, panInASquare).
    for (let stepNumber = 0; stepNumber < 48; stepNumber += 1) {
      const before = at;
      at = movedBy(12.5, 0, at);
      const step = mountAhead.begin(at);
      const near = tables.filter((table) => isIn(table, at, step?.reach.right ?? 0));
      const nearIds = new Set(near.map(({ id }) => id));
      const chosen = step?.choose(
        near
          .filter(({ id }) => !mounted.has(id))
          .map((table) => ({
            id: table.id,
            isInView: isIn(table, at),
            side: "right" as const,
            distance: Math.max(0, table.left * zoom + at.x - at.width),
          })),
        tables
          .filter(({ id }) => mounted.has(id) && !nearIds.has(id))
          .map((table) => ({
            id: table.id,
            isInView: false,
            side: "left" as const,
            distance: -((table.left + 240) * zoom + at.x),
          })),
      );
      const next = chosen
        ? new Set([...mounted, ...chosen.added].filter((id) => !chosen.removed.has(id)))
        : nearIds;
      const inView = tables.filter((table) => isIn(table, at));
      expect(inView.every(({ id }) => next.has(id))).toBe(true);
      addedCounts.push([...next].filter((id) => !mounted.has(id)).length);
      mostInColumn = Math.max(mostInColumn, inView.filter((table) => !isIn(table, before)).length);
      mounted = next;
    }
    expect(mostInColumn).toBeGreaterThanOrEqual(13);
    // The first column was 38 pixels away at rest, three steps.
    expect(Math.max(...addedCounts.slice(0, 5))).toBeLessThanOrEqual(8);
    expect(Math.max(...addedCounts.slice(5))).toBe(3);
  });

  test("PF-01.5 a hand that trembles does not turn the view, a real turn does", () => {
    const { mountAhead } = startedPan();
    expect(mountAhead.begin(movedBy(20 - turnPixels / 2, 2))!.reach.right).toBe(reachPixels);
    expect(mountAhead.begin(movedBy(20 - turnPixels))!.reach).toEqual({
      ...margins,
      left: reachPixels,
    });
  });

  test("PF-01.5 an axis that rests while the other one moves has the margin alone", () => {
    const { mountAhead } = startedPan();
    let reach = null;
    for (let down = 10; down <= 200; down += 10) {
      reach = mountAhead.begin(movedBy(20, down))!.reach;
    }
    expect(reach).toEqual({ ...margins, bottom: reachPixels });
  });

  test("PF-01.5 a view that never moved has exactly what is in view", () => {
    const mountAhead = new MountAhead();
    mountAhead.begin(view);
    expect(mountAhead.begin({ ...view })).toBeNull();
  });

  test("PF-01.5 a new list of tables while the view stands still leaves what is near on the page", () => {
    const { mountAhead } = startedPan();
    expect(mountAhead.begin(movedBy(20))!.reach.right).toBe(reachPixels);
  });

  test("PF-01.5 a first view, a jump, a zoom and a new size have exactly what is in view", () => {
    expect(new MountAhead().begin(view)).toBeNull();
    const last = movedBy(20);
    for (const next of [
      movedBy(900),
      movedBy(20, 400),
      { ...last, zoom: 1.1 },
      { ...last, width: 1200 },
    ]) {
      const { mountAhead } = startedPan();
      expect(mountAhead.begin(next)).toBeNull();
    }
  });

  test("RT-08.7 a pan that zooms a little with each step has exactly what is in view", () => {
    const { mountAhead } = startedPan();
    expect(mountAhead.begin({ ...movedBy(40), zoom: 1.0005 })).toBeNull();
  });

  test("PF-01.5 with large steps more come with each, so that none are left for the last one", () => {
    const mountAhead = new MountAhead();
    mountAhead.begin({ ...view, zoom: 0.35 });
    const step = mountAhead.begin(movedBy(25, 0, { ...view, zoom: 0.35 }))!;
    const column = waitingOnes(13).map((one) => ({ ...one, distance: 75 }));
    expect(step.choose(column, []).added.size).toBe(5);
  });
});
