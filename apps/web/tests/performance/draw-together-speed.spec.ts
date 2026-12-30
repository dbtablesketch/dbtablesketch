// Five people who draw at the same time on the large diagram cost nobody their page (RT-09.8), on the
// server build against the real binary, as in presence-speed.spec.ts. The page is one of them, and the
// connections of the other four are made outside the browser. Each measurement may be made once more
// when a task is too long.
import type { LiveDrawingMessage } from "@dbtablesketch/core-protocol";

import {
  chooseTool,
  isDrawing,
  isDrawingsNews,
  othersDrawings,
  share,
} from "../server/draw-together-steps";
import { present } from "../server/follow-steps";
import {
  connectPerson,
  type CrowdConnection,
  keepMoving,
  makeCrowd,
} from "../server/presence-crowd-steps";
import { recordLiveFrames } from "../server/presence-steps";
import { expect, test } from "../server/server-fixture";
import {
  type FrameReport,
  installFrameRecorder,
  measureRefresh,
  strokeAlong,
} from "./canvas-speed-pages";
import {
  budget,
  describeReport,
  middleTable,
  openLargeDiagram,
  placeOf,
  recordWhile,
} from "./live-speed-pages";

type DrawingSteps = LiveDrawingMessage["steps"];
type Place = { x: number; y: number };

const otherPeopleCount = 4;
/** What each of the others has drawn before the measurement. */
const earlierStrokeCount = 20;
/** The most messages about drawings that a person gets in a second, and that they send (RT-09.7). */
const mostReceivedPerSecond = 20;
const mostSentPerSecond = 10;
/** Messages that waited just before the first second and came in it. */
const lateMessages = 5;
const measuredMilliseconds = 10_000;
const drawEveryMilliseconds = 100;
/** A hand moves about 60 times a second, so this many places come with each message. */
const pointsPerMessage = 6;
/** A new stroke every 2 seconds. */
const messagesPerStroke = 20;

const colors = ["red", "blue", "green", "amber"] as const;

/** Where the pen of the person with this number is after so many places: round in loops. */
function penPlace(center: Place, personNumber: number, pointNumber: number): Place {
  const angle = personNumber * 1.5 + pointNumber / 15;
  const radius = 120 + personNumber * 40 + 60 * Math.sin(pointNumber / 40);
  return {
    x: Math.round(center.x + Math.cos(angle) * radius * 1.5),
    y: Math.round(center.y + Math.sin(angle) * radius),
  };
}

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
function keepDrawing(crowd: readonly CrowdConnection[], center: Place): () => void {
  const timers = crowd.map((connection, personNumber) => {
    const placesFrom = (firstPoint: number, count: number) =>
      Array.from({ length: count }, (_, place) =>
        penPlace(center, personNumber, firstPoint + place),
      );
    const earlierStrokes = Array.from({ length: earlierStrokeCount }, (_, strokeNumber) =>
      putStroke(personNumber, strokeNumber, placesFrom(strokeNumber * 45, 60)),
    );
    connection.draw([{ kind: "sharing", is_on: true }, ...earlierStrokes]);
    let messageNumber = 0;
    return setInterval(() => {
      const strokeNumber = earlierStrokeCount + Math.floor(messageNumber / messagesPerStroke);
      const points = placesFrom(messageNumber * pointsPerMessage, pointsPerMessage);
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

test(`RT-09.8 with ${otherPeopleCount + 1} people drawing on ${budget.tableCount} tables no main-thread task is over ${budget.longestTaskMilliseconds} ms`, async ({
  page,
  request,
  browser,
  playwright,
  server,
}, testInfo) => {
  test.setTimeout(300_000);
  await page.addInitScript(installFrameRecorder);
  const frames = recordLiveFrames(page);
  const { id, teamId, tables, adaPage } = await openLargeDiagram(
    { page, request, browser },
    server.origin,
    budget.tableCount,
  );
  await adaPage.context().close();
  const people = await makeCrowd({ request, playwright }, server.origin, teamId, otherPeopleCount);
  const crowd = await Promise.all(people.map((person) => connectPerson(person, server.origin, id)));
  const center = placeOf(middleTable(tables.length));
  // The server takes drawings only from somebody who has said that they present.
  crowd.forEach((connection) => connection.tell({ is_presenting: true }));
  const stopMoving = keepMoving(crowd, (personNumber, step) => ({
    is_presenting: true,
    cursor: penPlace(center, personNumber, step * pointsPerMessage),
  }));
  const stopDrawing = keepDrawing(crowd, center);

  await present(page);
  await share(page);
  await chooseTool(page, "Pen");
  await expect
    .poll(() => othersDrawings(page).count())
    .toBeGreaterThanOrEqual(otherPeopleCount * earlierStrokeCount);
  await measureRefresh(page);

  const attemptsByZoom: Record<string, FrameReport[]> = {};
  const isWithinBudget = (report: FrameReport) =>
    report.longestTaskMilliseconds <= budget.longestTaskMilliseconds;
  /** Draws lines beside each other for about 10 seconds. */
  const drawLines = async () => {
    const endsAt = Date.now() + measuredMilliseconds;
    for (let lineNumber = 0; Date.now() < endsAt; lineNumber += 1) {
      const from = { x: 400, y: 200 + (lineNumber % 10) * 50 };
      await strokeAlong(page, from, { x: 800, y: 60 }, 1500);
    }
  };
  // Presenting shows the whole diagram; at 100% there are the fewest tables and the largest strokes.
  for (const zoomName of ["the whole diagram", "100%"]) {
    if (zoomName === "100%") {
      await page.keyboard.press("ControlOrMeta+0");
      await page.waitForTimeout(1000);
    }
    const attempts: FrameReport[] = (attemptsByZoom[zoomName] = []);
    while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
      const startedAt = Date.now();
      const report = await recordWhile(page, drawLines);
      const endedAt = Date.now();
      attempts.push(report);
      console.log(describeReport(`Five people drawing, ${zoomName}`, report));

      const seconds = (endedAt - startedAt) / 1000;
      const meanwhile = frames.filter(({ at }) => at >= startedAt && at <= endedAt);
      const sent = meanwhile.filter((each) => each.isSent && isDrawing(each)).length;
      const received = meanwhile.filter((each) => !each.isSent && isDrawingsNews(each)).length;
      console.log(
        `In ${seconds.toFixed(1)} s the page got ${received} messages about drawings and sent ${sent}`,
      );
      expect(received).toBeLessThanOrEqual(seconds * mostReceivedPerSecond + lateMessages);
      expect(sent).toBeLessThanOrEqual(seconds * mostSentPerSecond + lateMessages);
      // Everybody did draw.
      expect(received).toBeGreaterThan(seconds * 5);
      expect(sent).toBeGreaterThan(seconds * 4);
    }
  }
  await testInfo.attach("drawing-together", {
    body: JSON.stringify(attemptsByZoom, null, 2),
    contentType: "application/json",
  });
  stopDrawing();
  stopMoving();
  for (const { person, problems } of crowd) {
    expect(problems, person.name).toEqual([]);
  }
  for (const [zoomName, attempts] of Object.entries(attemptsByZoom)) {
    const last = attempts.at(-1)!;
    expect(isWithinBudget(last), describeReport(zoomName, last)).toBe(true);
  }
  crowd.forEach(({ leave }) => leave());
});
