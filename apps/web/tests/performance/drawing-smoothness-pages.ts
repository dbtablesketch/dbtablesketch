// Shared steps of the measurements of drawing together (RT-09.8 to RT-09.11): people who draw without a
// page, what a page shows of somebody's pen or laser in each frame, where that pen really was, and what
// a page and the server's process cost meanwhile.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import type { CDPSession, Page } from "@playwright/test";

import type { LiveDrawingMessage } from "@dbtablesketch/core-protocol";

import { barButton, chooseTool, othersDrawings, type Place } from "../server/draw-together-steps";
import type { CrowdConnection } from "../server/presence-crowd-steps";
import { expect } from "../server/server-fixture";
import type { FrameReport } from "./canvas-speed-pages";
import { recordWhile } from "./live-speed-pages";

type DrawingSteps = LiveDrawingMessage["steps"];

type DrawTogetherBudget = {
  movedFrameShare: number;
  longestStopMilliseconds: number;
  trailDistancePixels: number;
  middleDelayMilliseconds: number;
  lateDelayMilliseconds: number;
  busierPoints: number;
  longStrokeFrameRatio: number;
  serverCoreShare: number;
  attempts: number;
};

export const drawTogetherBudget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { drawTogether: DrawTogetherBudget }
).drawTogether;

// People who draw without a page. They send as an editor does: when the sender of the app changes
// (drawing-sender.ts), these change with it.

/** What each of the others has drawn before a measurement. */
export const earlierStrokeCount = 20;
const drawEveryMilliseconds = 100;
/** A hand moves about 60 times a second, so this many places come with each message. */
export const pointsPerMessage = 6;
/** A new stroke every 2 seconds. */
const messagesPerStroke = 20;
/** The most points that an editor sends in one step (drawing-steps.ts). */
const mostStepPoints = 1000;

const colors = ["red", "blue", "green", "amber", "ink"] as const;

/** Where the pen of the person with this number is after so many places: round in loops. */
export function penPlace(center: Place, personNumber: number, pointNumber: number): Place {
  const angle = personNumber * 1.5 + pointNumber / 15;
  const radius = 120 + personNumber * 40 + 60 * Math.sin(pointNumber / 40);
  return {
    x: Math.round(center.x + Math.cos(angle) * radius * 1.5),
    y: Math.round(center.y + Math.sin(angle) * radius),
  };
}

const penPlaces = (center: Place, personNumber: number, firstPoint: number, count: number) =>
  Array.from({ length: count }, (_, place) => penPlace(center, personNumber, firstPoint + place));

function putStroke(
  personNumber: number,
  strokeNumber: number,
  points: Place[],
): DrawingSteps[number] {
  return {
    kind: "put_stroke",
    before: null,
    stroke: {
      id: `stroke-${strokeNumber}`,
      tool: strokeNumber % 5 === 4 ? "highlighter" : "pen",
      color: colors[personNumber]!,
      width: 4,
      points,
    },
  };
}

/** Everybody turns their toggle on, has drawn before, and draws on until the answer is called. */
export function keepDrawing(crowd: readonly CrowdConnection[], center: Place): () => void {
  const timers = crowd.map((connection, personNumber) => {
    const earlierStrokes = Array.from({ length: earlierStrokeCount }, (_, strokeNumber) =>
      putStroke(personNumber, strokeNumber, penPlaces(center, personNumber, strokeNumber * 45, 60)),
    );
    connection.draw([{ kind: "sharing", is_on: true }, ...earlierStrokes]);
    let messageNumber = 0;
    return setInterval(() => {
      const strokeNumber = earlierStrokeCount + Math.floor(messageNumber / messagesPerStroke);
      const firstPoint = messageNumber * pointsPerMessage;
      const points = penPlaces(center, personNumber, firstPoint, pointsPerMessage);
      connection.draw([
        messageNumber % messagesPerStroke === 0
          ? putStroke(personNumber, strokeNumber, points)
          : { kind: "add_points", id: `stroke-${strokeNumber}`, points },
      ]);
      messageNumber += 1;
    }, drawEveryMilliseconds);
  });
  return () => timers.forEach((timer) => clearInterval(timer));
}

/** Everybody turns their toggle on and goes round with the laser until the answer is called. */
export function keepPointing(crowd: readonly CrowdConnection[], center: Place): () => void {
  const timers = crowd.map((connection, personNumber) => {
    connection.draw([{ kind: "sharing", is_on: true }]);
    let messageNumber = 0;
    return setInterval(() => {
      const firstPoint = messageNumber * pointsPerMessage;
      const [, first, , second, , newest] = penPlaces(
        center,
        personNumber,
        firstPoint,
        pointsPerMessage,
      );
      // Every second place is told, since they come closer together than an editor tells them.
      connection.draw((at) => [
        {
          kind: "laser",
          laser: { ...newest!, color: colors[personNumber]!, size: "thick", at },
          way: [
            { ...first!, at: Math.max(0, at - 66) },
            { ...second!, at: Math.max(0, at - 33) },
          ],
        },
      ]);
      messageNumber += 1;
    }, drawEveryMilliseconds);
  });
  return () => timers.forEach((timer) => clearInterval(timer));
}

/** One person has drawn a stroke of so many points, and draws it on until the answer is called. */
export function keepGrowing(
  connection: CrowdConnection,
  center: Place,
  pointCount: number,
): () => void {
  connection.draw([
    { kind: "sharing", is_on: true },
    putStroke(0, 0, penPlaces(center, 0, 0, Math.min(pointCount, mostStepPoints))),
  ]);
  const addPoints = (firstPoint: number, count: number) =>
    connection.draw([
      { kind: "add_points", id: "stroke-0", points: penPlaces(center, 0, firstPoint, count) },
    ]);
  let nextPoint = Math.min(pointCount, mostStepPoints);
  while (nextPoint < pointCount) {
    const count = Math.min(pointCount - nextPoint, mostStepPoints);
    addPoints(nextPoint, count);
    nextPoint += count;
  }
  const timer = setInterval(() => {
    addPoints(nextPoint, pointsPerMessage);
    nextPoint += pointsPerMessage;
  }, drawEveryMilliseconds);
  return () => clearInterval(timer);
}

export function stopSharing(crowd: readonly CrowdConnection[]): void {
  crowd.forEach((connection) => connection.draw([{ kind: "sharing", is_on: false }]));
}

// What the watcher sees. Times are milliseconds on this computer's clock, which both pages share, and
// places are in the diagram.

type TimedPlace = Place & { at: number };
/** One frame, once it was painted: where the end of the stroke or the laser is, if there is one. */
type SeenFrame = { at: number; place: Place | null };
type SeenDrawing = {
  frames: SeenFrame[];
  /** Places along the laser's trail, from every sixth frame. */
  trailPlaces: TimedPlace[];
};
export type DrawnThing = "stroke" | "laser";

/**
 * Notes in each frame where the end of somebody's newest stroke, or their laser, is drawn. It reads the
 * elements after the frame was painted, so it does not matter whose animation frame ran first.
 */
async function startSeeing(page: Page, thing: DrawnThing, userId?: string): Promise<void> {
  await page.evaluate(
    ({ thing, layerSelector }) => {
      const seen: SeenDrawing = { frames: [], trailPlaces: [] };
      const recorder = { seen, isRecording: true };
      (window as unknown as { drawingRecorder: typeof recorder }).drawingRecorder = recorder;
      const viewport = document.querySelector<HTMLElement>(".svelte-flow__viewport")!;
      const strokeEnd = (): Place | null => {
        const path = [...document.querySelectorAll(`${layerSelector} path[data-drawing]`)].at(-1);
        // Every command of a path with absolute places ends with the place it goes to.
        const numbers = path
          ?.getAttribute("d")
          ?.slice(-80)
          .match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g);
        const [x, y] = numbers?.slice(-2).map(Number) ?? [];
        return x === undefined || y === undefined ? null : { x, y };
      };
      const laserPlace = (): Place | null => {
        const dot = document.querySelector(`${layerSelector} [data-laser-dot]`);
        if (dot === null) {
          return null;
        }
        const box = dot.getBoundingClientRect();
        const origin = viewport.getBoundingClientRect();
        const zoom = origin.width / viewport.offsetWidth;
        return {
          x: (box.left + box.width / 2 - origin.left) / zoom,
          y: (box.top + box.height / 2 - origin.top) / zoom,
        };
      };
      const noteTrail = (at: number) => {
        const pieces = document.querySelectorAll<SVGGeometryElement>(
          `${layerSelector} line, ${layerSelector} path`,
        );
        for (const piece of pieces) {
          if (piece.closest("[data-drawing]") !== null) {
            continue;
          }
          const length = piece.getTotalLength();
          for (let along = 0; along <= length; along += 3) {
            const { x, y } = piece.getPointAtLength(along);
            seen.trailPlaces.push({ at, x, y });
          }
        }
      };
      const painted = new MessageChannel();
      painted.port1.onmessage = () => {
        if (!recorder.isRecording) {
          painted.port1.close();
          return;
        }
        const at = performance.timeOrigin + performance.now();
        seen.frames.push({ at, place: thing === "stroke" ? strokeEnd() : laserPlace() });
        if (thing === "laser" && seen.frames.length % 6 === 0) {
          noteTrail(at);
        }
      };
      const step = () => {
        painted.port2.postMessage(null);
        if (recorder.isRecording) {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    },
    {
      thing,
      layerSelector:
        userId === undefined ? "[data-others-drawings]" : `[data-others-drawings="${userId}"]`,
    },
  );
}

const stopSeeing = (page: Page): Promise<SeenDrawing> =>
  page.evaluate(() => {
    const { drawingRecorder } = window as unknown as {
      drawingRecorder: { seen: SeenDrawing; isRecording: boolean };
    };
    drawingRecorder.isRecording = false;
    return drawingRecorder.seen;
  });

/** Notes every place of the pointer on the page of the person who draws, and when it was there. */
async function startNotingPen(page: Page): Promise<void> {
  await page.evaluate(() => {
    const viewport = document.querySelector<HTMLElement>(".svelte-flow__viewport")!;
    const origin = viewport.getBoundingClientRect();
    const zoom = origin.width / viewport.offsetWidth;
    const places: TimedPlace[] = [];
    const note = (event: PointerEvent) => {
      const coalesced = event.getCoalescedEvents();
      for (const { clientX, clientY, timeStamp } of coalesced.length > 0 ? coalesced : [event]) {
        places.push({
          at: performance.timeOrigin + timeStamp,
          x: (clientX - origin.left) / zoom,
          y: (clientY - origin.top) / zoom,
        });
      }
    };
    window.addEventListener("pointermove", note, { capture: true });
    (window as unknown as { penRecorder: { stop: () => TimedPlace[] } }).penRecorder = {
      stop: () => {
        window.removeEventListener("pointermove", note, { capture: true });
        return places;
      },
    };
  });
}

const stopNotingPen = (page: Page): Promise<TimedPlace[]> =>
  page.evaluate(() =>
    (window as unknown as { penRecorder: { stop: () => TimedPlace[] } }).penRecorder.stop(),
  );

/** Moves the pointer round a circle, about 60 times a second and at an even speed. */
export async function goRound(
  page: Page,
  {
    center,
    radius,
    roundMilliseconds,
  }: { center: Place; radius: number; roundMilliseconds: number },
  milliseconds: number,
): Promise<void> {
  const startedAt = performance.now();
  for (;;) {
    const elapsed = performance.now() - startedAt;
    if (elapsed >= milliseconds) {
      return;
    }
    const angle = (elapsed / roundMilliseconds) * 2 * Math.PI;
    await page.mouse.move(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius);
    const untilNext = 16 - (performance.now() - startedAt - elapsed);
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, untilNext)));
  }
}

// What the two records say together.

const distanceBetween = (first: Place, second: Place) =>
  Math.hypot(second.x - first.x, second.y - first.y);

/** The place at this part of the ordered values: 0.5 is the one in the middle. */
function valueAt(values: readonly number[], part: number): number {
  const ordered = [...values].sort((first, second) => first - second);
  return ordered[Math.min(ordered.length - 1, Math.floor(ordered.length * part))] ?? NaN;
}

/** How near the pen came to this place between two moments, and when it was nearest. */
function nearestOnPen(pen: readonly TimedPlace[], place: Place, from: number, until: number) {
  let nearest = { distance: Infinity, at: NaN };
  for (let index = 1; index < pen.length; index += 1) {
    const start = pen[index - 1]!;
    const end = pen[index]!;
    if (end.at < from || start.at > until) {
      continue;
    }
    const lengthSquared = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
    const along =
      lengthSquared === 0
        ? 0
        : ((place.x - start.x) * (end.x - start.x) + (place.y - start.y) * (end.y - start.y)) /
          lengthSquared;
    const part = Math.max(0, Math.min(1, along));
    const onPen = {
      x: start.x + (end.x - start.x) * part,
      y: start.y + (end.y - start.y) * part,
    };
    const distance = distanceBetween(place, onPen);
    if (distance < nearest.distance) {
      nearest = { distance, at: start.at + (end.at - start.at) * part };
    }
  }
  return nearest;
}

export type Smoothness = {
  frameCount: number;
  movedFrameShare: number;
  longestStopMilliseconds: number;
  /** The furthest from one frame to the next. */
  longestJump: number;
};

/** Below this, in diagram units, nobody sees that it moved. */
const leastMove = 0.05;

function smoothnessOf(frames: readonly SeenFrame[]): Smoothness {
  let movedCount = 0;
  let longestStopMilliseconds = 0;
  let longestJump = 0;
  let movedAt = frames[0]?.at ?? 0;
  frames.slice(1).forEach(({ at, place }, index) => {
    const before = frames[index]!.place;
    const distance = place === null || before === null ? 0 : distanceBetween(before, place);
    longestStopMilliseconds = Math.max(longestStopMilliseconds, at - movedAt);
    longestJump = Math.max(longestJump, distance);
    if (distance > leastMove) {
      movedCount += 1;
      movedAt = at;
    }
  });
  const frameCount = Math.max(0, frames.length - 1);
  return {
    frameCount,
    movedFrameShare: frameCount === 0 ? 0 : movedCount / frameCount,
    longestStopMilliseconds,
    longestJump,
  };
}

export type WatchReport = Smoothness & {
  middleDelayMilliseconds: number;
  /** 95 of 100 places are not later than this. */
  lateDelayMilliseconds: number;
  /** How far the laser's trail is from where the laser was, at most; 0 for a stroke. */
  trailDistancePixels: number;
  /** The pen itself, to tell a slow test computer from a slow app. */
  penMovesPerSecond: number;
  longestPenPauseMilliseconds: number;
};

const circleRadius = 150;
/** The laser goes round quickly, which shows its corners; the delay stays shorter than a round. */
const roundMillisecondsOf: Record<DrawnThing, number> = { stroke: 2500, laser: 1000 };
/** Until the first places have come, and the laser's way to the circle has faded. */
const beginningMilliseconds = 1200;

/**
 * One person goes round a circle with the pen or the laser, while another watches, both at 100%. The
 * one who draws shares already.
 */
export async function watchDrawing(
  { drawer, watcher }: { drawer: Page; watcher: Page },
  thing: DrawnThing,
  milliseconds: number,
): Promise<WatchReport> {
  const roundMilliseconds = roundMillisecondsOf[thing];
  const canvas = (await drawer.getByTestId("diagram-canvas").boundingBox())!;
  const center = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 };
  await chooseTool(drawer, thing === "stroke" ? "Pen" : "Laser pointer");
  await drawer.mouse.move(center.x + circleRadius, center.y);
  if (thing === "stroke") {
    await drawer.mouse.down();
  }
  await startNotingPen(drawer);
  await startSeeing(watcher, thing);
  const circle = { center, radius: circleRadius, roundMilliseconds };
  await goRound(drawer, circle, beginningMilliseconds + milliseconds);
  const { frames, trailPlaces } = await stopSeeing(watcher);
  const pen = await stopNotingPen(drawer);
  if (thing === "stroke") {
    await drawer.mouse.up();
    await barButton(drawer, "Clear all drawings").click();
    await expect(othersDrawings(watcher)).toHaveCount(0);
  }

  const beganAt = pen[0]!.at + beginningMilliseconds;
  const endedAt = pen.at(-1)!.at;
  const measuredFrames = frames.filter(({ at }) => at >= beganAt && at <= endedAt);
  // Less than a round, so that a place on the circle belongs to one moment only.
  const longestDelay = roundMilliseconds * 0.9;
  const delays = measuredFrames.flatMap(({ at, place }) =>
    place === null ? [] : [at - nearestOnPen(pen, place, at - longestDelay, at).at],
  );
  const trailDistances = trailPlaces
    .filter(({ at }) => at >= beganAt && at <= endedAt)
    .map((place) => nearestOnPen(pen, place, -Infinity, Infinity).distance);
  const pauses = pen.slice(1).map(({ at }, index) => at - pen[index]!.at);
  return {
    ...smoothnessOf(measuredFrames),
    middleDelayMilliseconds: valueAt(delays, 0.5),
    lateDelayMilliseconds: valueAt(delays, 0.95),
    trailDistancePixels: trailDistances.reduce((most, distance) => Math.max(most, distance), 0),
    penMovesPerSecond: (pen.length * 1000) / (endedAt - pen[0]!.at),
    longestPenPauseMilliseconds: Math.max(0, ...pauses),
  };
}

/** What a page shows of somebody's drawing that goes on by itself, as in the design preview. */
export async function seeDrawing(
  page: Page,
  thing: DrawnThing,
  userId: string,
  milliseconds: number,
): Promise<Smoothness> {
  await startSeeing(page, thing, userId);
  await page.waitForTimeout(milliseconds);
  return smoothnessOf((await stopSeeing(page)).frames);
}

// Late messages.

const liveAddress = /\/api\/diagrams\/[^/]+\/live$/;
/** How late each message is, one after the other and then from the beginning, so two runs are alike. */
const latenessMilliseconds = [0, 35, 80, 10, 60, 0, 75, 20, 45, 5, 80, 30, 0, 65, 15, 50];

/** Once turned on, what the server tells the page comes up to 80 ms late. Call it before the diagram is opened. */
export async function makeMessagesLate(page: Page): Promise<(isLate: boolean) => void> {
  let areMessagesLate = false;
  await page.routeWebSocket(liveAddress, (socket) => {
    const server = socket.connectToServer();
    let messageNumber = 0;
    let lastSent = Promise.resolve();
    server.onMessage((message) => {
      const lateness = areMessagesLate
        ? latenessMilliseconds[messageNumber++ % latenessMilliseconds.length]!
        : 0;
      const isDue =
        lateness === 0
          ? Promise.resolve()
          : new Promise<void>((resolve) => setTimeout(resolve, lateness));
      // None overtakes another.
      lastSent = lastSent.then(() => isDue).then(() => socket.send(message));
    });
  });
  return (isLate) => (areMessagesLate = isLate);
}

// What it costs.

export type Cost = {
  /** Shares of the time in which the page's main thread was busy, and with what. */
  busyShare: number;
  scriptShare: number;
  styleShare: number;
  layoutShare: number;
  scriptMillisecondsPerFrame: number;
  /** All that the main thread did, for each frame. */
  taskMillisecondsPerFrame: number;
  /** The share of one core that the server's process needed; null without a server. */
  serverCoreShare: number | null;
  frames: FrameReport;
};

/** The processor time that a process has used until now, in seconds. */
function processorSecondsOf(processId: number): number {
  if (process.platform === "linux") {
    // `ps` tells whole seconds there. The times are in hundredths, behind the name in brackets.
    const status = readFileSync(`/proc/${processId}/stat`, "utf8");
    const fields = status.slice(status.lastIndexOf(")") + 2).split(" ");
    return (Number(fields[11]) + Number(fields[12])) / 100;
  }
  const time = execFileSync("ps", ["-o", "time=", "-p", String(processId)], { encoding: "utf8" });
  return time
    .trim()
    .split(":")
    .reduce((seconds, part) => seconds * 60 + Number(part), 0);
}

export async function openCostMeter(page: Page): Promise<CDPSession> {
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  return session;
}

async function readMetrics(session: CDPSession): Promise<Record<string, number>> {
  const { metrics } = await session.send("Performance.getMetrics");
  return Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
}

/** What the page costs while something happens. The page has the frame recorder (canvas-speed-pages.ts). */
export async function measureCost(
  page: Page,
  session: CDPSession,
  doSomething: () => Promise<void>,
  serverProcessId?: number,
): Promise<Cost> {
  const readServer = () =>
    serverProcessId === undefined ? null : processorSecondsOf(serverProcessId);
  const [before, serverBefore] = [await readMetrics(session), readServer()];
  const frames = await recordWhile(page, doSomething);
  const [after, serverAfter] = [await readMetrics(session), readServer()];
  const spent = (name: string) => (after[name] ?? NaN) - (before[name] ?? NaN);
  const seconds = spent("Timestamp");
  const frameCount = Math.max(1, frames.frameCount);
  return {
    busyShare: spent("TaskDuration") / seconds,
    scriptShare: spent("ScriptDuration") / seconds,
    styleShare: spent("RecalcStyleDuration") / seconds,
    layoutShare: spent("LayoutDuration") / seconds,
    scriptMillisecondsPerFrame: (spent("ScriptDuration") * 1000) / frameCount,
    taskMillisecondsPerFrame: (spent("TaskDuration") * 1000) / frameCount,
    serverCoreShare:
      serverBefore === null || serverAfter === null ? null : (serverAfter - serverBefore) / seconds,
    frames,
  };
}

export const setSlowdown = (session: CDPSession, rate: number) =>
  session.send("Emulation.setCPUThrottlingRate", { rate });

// The tables in the log.

/** Lines with their cells under each other; the first line names them. */
export function describeTable(lines: readonly (readonly string[])[]): string {
  const widths = lines[0]!.map((_, column) =>
    Math.max(...lines.map((line) => line[column]?.length ?? 0)),
  );
  return lines
    .map((line) => line.map((cell, column) => cell.padEnd(widths[column]!)).join("  "))
    .map((line) => line.trimEnd())
    .join("\n");
}

const percent = (share: number) => `${(share * 100).toFixed(1)}%`;

export const smoothnessTitles = ["", "frames", "moved", "longest stop", "longest jump"];

export const smoothnessCells = (name: string, report: Smoothness): string[] => [
  name,
  String(report.frameCount),
  percent(report.movedFrameShare),
  `${report.longestStopMilliseconds.toFixed(0)} ms`,
  `${report.longestJump.toFixed(1)} px`,
];

export const watchTitles = [
  ...smoothnessTitles,
  "delay, middle",
  "delay, 95 of 100",
  "trail off by",
  "the pen itself",
];

export const watchCells = (name: string, report: WatchReport): string[] => [
  ...smoothnessCells(name, report),
  `${report.middleDelayMilliseconds.toFixed(0)} ms`,
  `${report.lateDelayMilliseconds.toFixed(0)} ms`,
  `${report.trailDistancePixels.toFixed(1)} px`,
  `${report.penMovesPerSecond.toFixed(0)} moves/s, longest pause ${report.longestPenPauseMilliseconds.toFixed(0)} ms`,
];

export const costTitles = [
  "",
  "busy",
  "script",
  "style",
  "layout",
  "script/frame",
  "all/frame",
  "frames/s",
  "longest frame",
  "longest task",
  "server",
];

export const costCells = (name: string, cost: Cost): string[] => [
  name,
  percent(cost.busyShare),
  percent(cost.scriptShare),
  percent(cost.styleShare),
  percent(cost.layoutShare),
  `${cost.scriptMillisecondsPerFrame.toFixed(2)} ms`,
  `${cost.taskMillisecondsPerFrame.toFixed(2)} ms`,
  cost.frames.framesPerSecond.toFixed(0),
  `${cost.frames.longestFrameMilliseconds.toFixed(0)} ms`,
  `${cost.frames.longestTaskMilliseconds.toFixed(0)} ms`,
  cost.serverCoreShare === null ? "" : percent(cost.serverCoreShare),
];
