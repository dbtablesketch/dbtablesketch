// What the others share, as this person's editor keeps it (RT-09.2, RT-09.4, RT-09.5), and the toggle.
import type { LiveDrawingMessage, LiveDrawingsMessage } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { fakeTimer } from "#lib/features/live/live-session-steps.ts";
import type { PresentPerson } from "#lib/features/presence/present-people-list.ts";

import { glidingDrawings, playLateMilliseconds } from "./drawing-glide.ts";
import { DrawingTogether } from "./drawing-together.svelte.ts";
import { type DrawingStroke, PresentationDrawing } from "./presentation-drawing.svelte.ts";
import { SharedDrawings } from "./shared-drawings.svelte.ts";

const personNamed = (userId: string): PresentPerson => ({
  userId,
  name: userId,
  initials: userId.slice(0, 1),
  access: "edit",
  isGuest: false,
  colorNumber: 1,
});

function pretendFrames() {
  let nextRun: (() => void) | null = null;
  return {
    request: (run: () => void) => {
      nextRun = run;
      return 1;
    },
    cancel: () => (nextRun = null),
    get isWaiting() {
      return nextRun !== null;
    },
    /** The browser makes its next picture. */
    pass: () => {
      const run = nextRun;
      nextRun = null;
      run?.();
    },
  };
}

function drawingsWith(people: Record<string, string> = { tab1: "sara", tab2: "omar" }) {
  const timer = fakeTimer();
  const frames = pretendFrames();
  const shared = new SharedDrawings({
    personOf: (connectionId) =>
      people[connectionId] === undefined ? null : personNamed(people[connectionId]),
    timers: timer,
    frames,
  });
  return { shared, timer, frames, people };
}

const penStroke = (id: string, places: number[]): DrawingStroke => ({
  id,
  tool: "pen",
  color: "red",
  width: 4,
  points: places.map((x) => ({ x, y: 0 })),
});
const put = (stroke: DrawingStroke) => ({ kind: "put_stroke", stroke, before: null }) as const;
const news = (
  people: Record<string, LiveDrawingsMessage["people"][number]["steps"]>,
  changes: Partial<LiveDrawingsMessage> = {},
  at = 0,
): LiveDrawingsMessage => ({
  type: "drawings",
  is_first: false,
  people: Object.entries(people).map(([connection_id, steps]) => ({ connection_id, at, steps })),
  left: [],
  ...changes,
});

describe("what the others share", () => {
  test("RT-09.2 is kept by connection, so the same id is two strokes", () => {
    const { shared } = drawingsWith();
    const first = {
      tab1: [put(penStroke("stroke-1", [0]))],
      tab2: [put(penStroke("stroke-1", [5]))],
    };
    shared.take(news(first, { is_first: true }));
    shared.take(news({ tab1: [{ kind: "remove_strokes", ids: ["stroke-1"] }] }));
    expect(
      shared.drawings.map(({ connectionId, strokes }) => [connectionId, strokes.length]),
    ).toEqual([
      ["tab1", 0],
      ["tab2", 1],
    ]);
  });

  test("whatever comes before the first message is passed over", () => {
    const { shared } = drawingsWith();
    shared.take(news({ tab1: [put(penStroke("old", [0]))] }));
    expect(shared.drawings).toEqual([]);
    shared.take(news({ tab1: [] }, { is_first: true }));
    expect(shared.drawings.map(({ strokes }) => strokes)).toEqual([[]]);
    shared.clear();
    expect(shared.drawings).toEqual([]);
    shared.take(news({ tab1: [put(penStroke("late", [0]))] }));
    expect(shared.drawings).toEqual([]);
  });

  test("a connection that left and is there again has begun anew", () => {
    const { shared } = drawingsWith();
    shared.take(news({ tab1: [put(penStroke("first", [0]))] }, { is_first: true }));
    shared.take(news({ tab1: [put(penStroke("second", [0]))] }, { left: ["tab1"] }));
    expect(shared.drawings[0]!.strokes.map(({ id }) => id)).toEqual(["second"]);
    shared.take(news({}, { left: ["tab1"] }));
    expect(shared.drawings).toEqual([]);
  });

  test("RT-09.5 who shares is named once, also when their drawings came before them", () => {
    const { shared, people } = drawingsWith({ tab1: "sara", tab3: "sara" });
    shared.take(news({ tab1: [], tab2: [], tab3: [] }, { is_first: true }));
    expect(shared.sharers.map(({ name }) => name)).toEqual(["sara"]);
    people.tab2 = "omar";
    shared.show();
    expect(shared.sharers.map(({ name }) => name)).toEqual(["sara", "omar"]);
    const { sharers } = shared;
    shared.take(news({ tab1: [put(penStroke("first", [0]))] }));
    // The same list, so nothing is said again.
    expect(shared.sharers).toBe(sharers);
  });

  test("RT-09.9 a stroke is played a little later than it was drawn, and the frames end with it", () => {
    const { shared, timer, frames } = drawingsWith();
    shared.take(news({ tab1: [put(penStroke("first", [0, 10]))] }, { is_first: true }));
    expect(frames.isWaiting).toBe(false);
    timer.advance(100);
    const points = [{ x: 20, y: 0 }];
    shared.take(news({ tab1: [{ kind: "add_points", id: "first", points }] }, {}, 100));
    const placesNow = () =>
      glidingDrawings(shared.drawings[0]!, shared.now).strokes[0]!.points.map(({ x }) => x);
    expect(placesNow()).toEqual([0, 10]);
    timer.advance(playLateMilliseconds - 50);
    frames.pass();
    expect(placesNow()).toEqual([0, 10, 15]);
    expect(frames.isWaiting).toBe(true);
    timer.advance(50);
    frames.pass();
    expect(placesNow()).toEqual([0, 10, 20]);
    expect(shared.drawings[0]!.glides!.size).toBe(0);
    expect(frames.isWaiting).toBe(false);
  });

  const laserAt = (x: number, at: number, way: { x: number; y: number; at: number }[] = []) =>
    news(
      { tab1: [{ kind: "laser", laser: { x, y: 0, color: "green", size: "thin", at }, way }] },
      { is_first: at === 0 },
      at,
    );

  test("RT-09.2 a laser leaves a trail of the places it came by, which fades", () => {
    const { shared, timer, frames } = drawingsWith();
    shared.take(laserAt(0, 0));
    timer.advance(100);
    shared.take(laserAt(20, 100, [{ x: 10, y: 0, at: 50 }]));
    // The same place in another color: the trail needs a time of its own for each place.
    shared.take(laserAt(20, 100));
    expect(shared.drawings[0]).toMatchObject({
      laserTrail: [
        { x: 0, time: 0 },
        { x: 10, time: 50 },
        { x: 20, time: 100 },
      ],
      laserColor: "green",
      laserSize: "thin",
    });
    // What the person's editor says once its own trail has faded cuts nothing off here.
    shared.take(news({ tab1: [{ kind: "laser", laser: null }] }, {}, 100));
    expect(shared.drawings[0]!.laserTrail).toHaveLength(3);
    timer.advance(500 + playLateMilliseconds);
    frames.pass();
    expect(shared.drawings[0]!.laserTrail).toHaveLength(2);
    timer.advance(100);
    frames.pass();
    expect(shared.drawings[0]!.laserTrail).toEqual([]);
    expect(frames.isWaiting).toBe(false);
  });

  test("RT-09.2 a laser's trail does not grow in a hidden tab, which gets no frames", () => {
    const { shared, timer } = drawingsWith();
    for (let x = 0; x < 100; x += 1) {
      shared.take(laserAt(x, x * 100));
      timer.advance(100);
    }
    expect(shared.drawings[0]!.laserTrail.length).toBeLessThan(10);
    expect(shared.drawings[0]!.laserTrail.at(-1)).toMatchObject({ x: 99 });
  });
});

describe("the toggle", () => {
  function togetherWith() {
    const timer = fakeTimer();
    const drawing = new PresentationDrawing();
    const sent: LiveDrawingMessage["steps"][] = [];
    const page = { isPresenting: true };
    const together = new DrawingTogether({
      drawing,
      isPresenting: () => page.isPresenting,
      send: ({ steps }) => sent.push(steps) > 0,
      personOf: personNamed,
      timers: timer,
      frames: pretendFrames(),
    });
    together.setSomebodyHere(true);
    together.setKnownToPresent(true);
    /** Everything that was drawn is noticed and sent. Effects do not run here, so they are called. */
    const settle = () => {
      together.notePresenting(page.isPresenting);
      if (together.isOn) {
        together.noteDrawing();
      }
      timer.advance(100);
    };
    return { together, drawing, sent, page, settle };
  }

  test("RT-09.1 is off when presenting starts, and nothing is sent before it is on", () => {
    const { together, drawing, sent, page, settle } = togetherWith();
    expect(together.isOn).toBe(false);
    drawing.startStroke("pen", { x: 0, y: 0 }, 1);
    settle();
    expect(sent).toEqual([]);
    together.onToggle();
    settle();
    expect(together.isOn).toBe(true);
    expect(sent.at(-1)!.map(({ kind }) => kind)).toEqual(["sharing", "put_stroke"]);
    page.isPresenting = false;
    drawing.reset();
    settle();
    expect(sent.at(-1)).toEqual([{ kind: "sharing", is_on: false }]);
    page.isPresenting = true;
    settle();
    expect(together.isOn).toBe(false);
    together.close();
  });

  test("RT-09.2 a stroke is sent while it is drawn, without anything else that happens", () => {
    const { together, drawing, sent, settle } = togetherWith();
    together.onToggle();
    drawing.startStroke("pen", { x: 0, y: 0 }, 1);
    settle();
    drawing.extendStroke({ x: 10, y: 0 });
    settle();
    expect(sent.at(-1)).toMatchObject([{ kind: "add_points", points: [{ x: 10, y: 0 }] }]);
    drawing.finishStroke();
    drawing.startStroke("box", { x: 0, y: 0 }, 1);
    drawing.extendStroke({ x: 50, y: 50 });
    settle();
    drawing.extendStroke({ x: 60, y: 50 });
    settle();
    expect(sent.at(-1)).toMatchObject([
      { kind: "put_stroke", stroke: { tool: "box", points: [{ x: 0 }, { x: 60 }] } },
    ]);
    together.close();
  });

  test("RT-09.4 undo and Clear all leave what the others share", () => {
    const { together, drawing } = togetherWith();
    together.take(news({ sara: [put(penStroke("stroke-1", [0]))] }, { is_first: true }));
    drawing.startStroke("pen", { x: 0, y: 0 }, 1);
    drawing.finishStroke();
    expect(drawing.eraseAt({ x: 0, y: 0 }, 8, true)).toBe(true);
    drawing.undo();
    drawing.clearAll();
    drawing.undo();
    drawing.undo();
    expect(drawing.canUndo).toBe(false);
    expect(together.others.drawings[0]!.strokes).toHaveLength(1);
    expect(together.sharerNames).toEqual(["sara"]);
    together.close();
  });
});
