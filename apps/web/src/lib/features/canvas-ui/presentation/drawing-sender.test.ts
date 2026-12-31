// What is told of one's own drawings, and how often (RT-09.2, RT-09.4, RT-09.7).
import type { LiveDrawingMessage } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { fakeTimer } from "#lib/features/live/live-session-steps.ts";

import {
  DrawingSender,
  refusalShownMilliseconds,
  refusedWaitMilliseconds,
  sendAgainMilliseconds,
  sendDrawingEveryMilliseconds,
} from "./drawing-sender.ts";
import { DrawingServerCopy, greatestOffset } from "./drawing-server-copy.ts";
import { PresentationDrawing } from "./presentation-drawing.svelte.ts";

type Steps = LiveDrawingMessage["steps"];

function senderWith({
  isOn = true,
  isSomebodyHere = true,
  bounds = {},
}: {
  isOn?: boolean;
  isSomebodyHere?: boolean;
  bounds?: ConstructorParameters<typeof DrawingServerCopy>[0];
} = {}) {
  const timer = fakeTimer();
  const drawing = new PresentationDrawing();
  const server = new DrawingServerCopy(bounds);
  const sent: Steps[] = [];
  const sentTimes: number[] = [];
  const toldRefusals: boolean[] = [];
  const network = { isBehind: false };
  const sender = new DrawingSender({
    drawing,
    send: ({ at, steps }) => {
      if (network.isBehind) {
        return false;
      }
      sent.push(steps);
      sentTimes.push(at);
      const refusal = server.take(steps);
      if (refusal !== null) {
        // It comes after the message is on its way.
        timer.setTimer(() => sender.takeRefusal(refusal), 0);
      }
      return true;
    },
    onRefusedChange: (isRefused) => toldRefusals.push(isRefused),
    timers: timer,
  });
  sender.setSomebodyHere(isSomebodyHere);
  sender.setKnownToPresent(true);
  sender.setOn(isOn);
  /** The next message is due, and its answer comes. */
  const goOn = (messageCount = 1) => {
    for (let count = 0; count < messageCount; count += 1) {
      sender.noteChange();
      timer.advance(sendDrawingEveryMilliseconds);
      timer.advance(0);
    }
  };
  const drawDot = (x: number) => {
    drawing.startStroke("pen", { x, y: 0 }, 1);
    drawing.finishStroke();
  };
  return { sender, timer, drawing, server, sent, sentTimes, toldRefusals, network, goOn, drawDot };
}

const kindsOf = (messages: readonly Steps[]) =>
  messages.map((steps) => steps.map(({ kind }) => kind));

describe("sending", () => {
  test("RT-09.1 nothing is sent while the toggle is off", () => {
    const { sent, drawDot, drawing, goOn } = senderWith({ isOn: false });
    drawDot(0);
    drawing.moveLaser({ x: 1, y: 1 }, 0);
    goOn(5);
    expect(sent).toEqual([]);
  });

  test("RT-09.2 what was drawn before the toggle is told with it, and off takes it away", () => {
    const { sender, sent, server, drawing, drawDot, goOn } = senderWith({ isOn: false });
    drawDot(0);
    sender.setOn(true);
    goOn();
    expect(kindsOf(sent)).toEqual([["sharing", "put_stroke"]]);
    expect(greatestOffset(server.strokes!, drawing.strokes)).toBe(0);
    sender.setOn(false);
    goOn(3);
    expect(sent.slice(1)).toEqual([[{ kind: "sharing", is_on: false }]]);
    expect(server.strokes).toBeNull();
  });

  test("RT-09.7 a pen and a laser that move all the time make at most 10 messages a second", () => {
    const { sender, sent, server, drawing, timer } = senderWith();
    timer.advance(0);
    sent.length = 0;
    drawing.startStroke("pen", { x: 0, y: 0 }, 1);
    for (let moved = 1; moved <= 100; moved += 1) {
      drawing.extendStroke({ x: moved, y: moved / 3 });
      drawing.moveLaser({ x: moved, y: 0 }, timer.now());
      sender.noteChange();
      timer.advance(10);
    }
    expect(sent.length).toBeGreaterThanOrEqual(9);
    expect(sent.length).toBeLessThanOrEqual(11);
    timer.advance(sendDrawingEveryMilliseconds);
    // Already while it is drawn, and once put only its new points.
    expect(server.strokes![0]!.points).toHaveLength(101);
    expect(sent.flat().filter(({ kind }) => kind === "put_stroke")).toHaveLength(1);
    expect(server.laser).toMatchObject({ x: 100, y: 0, color: "red", size: "thick" });
  });

  test("RT-09.9 a message says when it was sent, and has the laser's way with its times", () => {
    const { sender, sent, sentTimes, drawing, timer } = senderWith();
    timer.advance(500);
    // The clock begins with the sharing.
    expect(sentTimes).toEqual([0]);
    for (let moved = 1; moved <= 20; moved += 1) {
      timer.advance(10);
      drawing.moveLaser({ x: moved, y: 0 }, timer.now());
      sender.noteChange();
    }
    timer.advance(sendDrawingEveryMilliseconds);
    const told = sent
      .slice(1)
      .flatMap((steps) =>
        steps.flatMap((step) =>
          step.kind === "laser" && step.laser !== null ? [...(step.way ?? []), step.laser] : [],
        ),
      );
    // Each place at its time, the newest among them, and none told twice.
    expect(told.every(({ x, at }) => at === x * 10)).toBe(true);
    expect(told.at(-1)).toMatchObject({ x: 20 });
    const gaps = told.slice(1).map(({ at }, index) => at - told[index]!.at);
    expect(Math.min(...gaps)).toBeGreaterThan(0);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(40);
    expect(told.length).toBeLessThan(12);
  });

  test("the laser is taken away once its trail has faded", () => {
    const { drawing, server, goOn } = senderWith();
    drawing.moveLaser({ x: 5, y: 5 }, 0);
    goOn();
    expect(server.laser).toMatchObject({ x: 5, y: 5 });
    drawing.fadeLaser(10_000);
    goOn();
    expect(server.laser).toBeNull();
  });

  test("RT-09.2 erase, undo, redo and Clear all change what is shared", () => {
    const { drawing, server, drawDot, goOn } = senderWith();
    const sharedPlaces = () => server.strokes!.map(({ points }) => points[0]!.x);
    [0, 100, 200].forEach(drawDot);
    goOn();
    expect(sharedPlaces()).toEqual([0, 100, 200]);
    drawing.eraseAt({ x: 100, y: 0 }, 8, true);
    goOn();
    expect(sharedPlaces()).toEqual([0, 200]);
    drawing.undo();
    goOn();
    expect(sharedPlaces()).toEqual([0, 100, 200]);
    drawing.redo();
    goOn();
    expect(sharedPlaces()).toEqual([0, 200]);
    drawing.clearAll();
    goOn();
    expect(sharedPlaces()).toEqual([]);
  });

  test("nothing is sent to nobody, and whoever comes is told all", () => {
    const { sender, sent, server, drawDot, goOn } = senderWith({ isSomebodyHere: false });
    drawDot(0);
    goOn(3);
    expect(sent).toEqual([]);
    sender.setSomebodyHere(true);
    goOn();
    expect(server.strokes).toHaveLength(1);
    // The toggle goes off also while nobody is here, so that nobody who comes finds the drawings.
    sender.setSomebodyHere(false);
    sender.setOn(false);
    goOn();
    expect(server.strokes).toBeNull();
  });

  test("a new connection is told all again, once it has heard that the person presents", () => {
    const { sender, sent, drawDot, goOn } = senderWith();
    drawDot(0);
    goOn();
    sender.setKnownToPresent(false);
    drawDot(100);
    goOn(3);
    expect(sent).toHaveLength(1);
    sender.setKnownToPresent(true);
    goOn();
    expect(kindsOf(sent)[1]).toEqual(["sharing", "put_stroke", "put_stroke"]);
  });

  test("while the network has not taken the last message, what is drawn is gathered", () => {
    const { sent, server, network, drawing, drawDot, goOn } = senderWith();
    goOn();
    network.isBehind = true;
    [0, 100, 200].forEach((x) => {
      drawDot(x);
      goOn();
    });
    drawing.undo();
    expect(sent).toHaveLength(1);
    network.isBehind = false;
    goOn();
    expect(kindsOf(sent)[1]).toEqual(["put_stroke", "put_stroke"]);
    expect(server.strokes).toHaveLength(2);
  });

  test("RT-09.9 what waited goes out as soon as the network can take it, and the next a turn later", () => {
    const { sender, sent, sentTimes, network, drawDot, timer } = senderWith();
    timer.advance(0);
    network.isBehind = true;
    drawDot(0);
    sender.noteChange();
    timer.advance(sendDrawingEveryMilliseconds);
    network.isBehind = false;
    timer.advance(sendAgainMilliseconds);
    drawDot(100);
    sender.noteChange();
    timer.advance(sendDrawingEveryMilliseconds - 1);
    expect(sent).toHaveLength(2);
    timer.advance(1);
    expect(sentTimes).toEqual([0, 120, 220]);
  });

  test("RT-09.7 no message is longer than the server takes, however much there is to tell", () => {
    const { sender, sent, server, drawing, goOn } = senderWith({ isOn: false });
    for (let stroke = 0; stroke < 4; stroke += 1) {
      drawing.startStroke("pen", { x: 0, y: 0 }, 1);
      for (let moved = 1; moved < 4000; moved += 1) {
        drawing.extendStroke({ x: moved * 1.23, y: -moved * 4.56 });
      }
      drawing.finishStroke();
    }
    sender.setOn(true);
    goOn(20);
    for (const steps of sent) {
      expect(JSON.stringify({ type: "drawing", steps }).length).toBeLessThan(64 * 1024);
    }
    expect(greatestOffset(server.strokes!, drawing.strokes)).toBeLessThan(0.03);
  });
});

describe("RT-09.7 what the server refuses", () => {
  test("is said once and left out, and shared when there is room", () => {
    const { server, timer, drawing, drawDot, goOn, toldRefusals } = senderWith({
      bounds: { mostStrokes: 3 },
    });
    [0, 100, 200, 300, 400].forEach((x) => {
      drawDot(x);
      goOn();
    });
    goOn(3);
    expect(toldRefusals).toEqual([true]);
    const sharedPlaces = () => server.strokes!.map(({ points }) => points[0]!.x);
    expect(sharedPlaces()).toEqual([0, 100, 200]);
    // Room for one of the two.
    drawing.eraseAt({ x: 0, y: 0 }, 8, true);
    goOn(3);
    expect(sharedPlaces()).toEqual([100, 200, 300]);
    expect(toldRefusals).toEqual([true]);
    drawing.eraseAt({ x: 100, y: 0 }, 8, true);
    goOn(3);
    expect(sharedPlaces()).toEqual([200, 300, 400]);
    timer.advance(refusalShownMilliseconds);
    expect(toldRefusals).toEqual([true, false]);
  });

  test("a stroke that gets too long ends for the others, is not sent again, and can be erased", () => {
    const { server, sent, drawing, drawDot, goOn, toldRefusals } = senderWith({
      bounds: { mostStrokePoints: 50 },
    });
    drawing.startStroke("pen", { x: 0, y: 0 }, 1);
    for (let moved = 1; moved <= 80; moved += 1) {
      drawing.extendStroke({ x: moved, y: 0 });
      if (moved % 20 === 0) {
        goOn();
      }
    }
    expect(server.strokes![0]!.points).toHaveLength(41);
    expect(toldRefusals).toEqual([true]);
    drawing.finishStroke();
    const sentCount = sent.length;
    goOn(3);
    expect(sent).toHaveLength(sentCount);
    drawDot(500);
    goOn();
    expect(server.strokes).toHaveLength(2);
    drawing.eraseAt({ x: 40, y: 0 }, 8, true);
    goOn();
    expect(server.strokes).toHaveLength(1);
  });

  test("a text that is too long is not sent", () => {
    const { server, drawing, goOn, toldRefusals } = senderWith();
    // Counted as the server does: each of these is one character of two units.
    drawing.saveText({ point: { x: 0, y: 0 }, text: "😀".repeat(2000), size: 20 });
    drawing.saveText({ point: { x: 0, y: 50 }, text: "a".repeat(2001), size: 20 });
    goOn(2);
    expect(server.strokes!.map(({ text }) => text)).toEqual(["😀".repeat(2000)]);
    expect(toldRefusals).toEqual([true]);
  });

  test("after a message of which nothing was taken it all begins anew, a second later", () => {
    const { sender, sent, timer, drawDot, goOn, toldRefusals } = senderWith();
    drawDot(0);
    goOn();
    for (let count = 0; count < 5; count += 1) {
      sender.takeRefusal({ type: "drawing_refused", code: "too_many_messages", stroke_ids: [] });
    }
    drawDot(100);
    goOn(5);
    expect(sent).toHaveLength(1);
    expect(toldRefusals).toEqual([true]);
    timer.advance(refusedWaitMilliseconds);
    expect(kindsOf(sent)[1]).toEqual(["sharing", "put_stroke", "put_stroke"]);
  });
});
