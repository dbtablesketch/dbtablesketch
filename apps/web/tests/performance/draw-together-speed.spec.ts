// Five people who draw at the same time on the large diagram cost nobody their page (RT-09.8), on the
// server build against the real binary, as in presence-speed.spec.ts. The page is one of them, and the
// connections of the other four are made outside the browser. Each measurement may be made once more
// when a task is too long.
import {
  chooseTool,
  isDrawing,
  isDrawingsNews,
  othersDrawings,
  share,
} from "../server/draw-together-steps";
import { present, zoomToFullSizeWhilePresenting } from "../server/follow-steps";
import { connectPerson, keepMoving, makeCrowd } from "../server/presence-crowd-steps";
import { recordLiveFrames } from "../server/presence-steps";
import { expect, test } from "../server/server-fixture";
import {
  type FrameReport,
  installFrameRecorder,
  measureRefresh,
  strokeAlong,
} from "./canvas-speed-pages";
import {
  earlierStrokeCount,
  keepDrawing,
  penPlace,
  pointsPerMessage,
} from "./drawing-smoothness-pages";
import {
  budget,
  describeReport,
  middleTable,
  openLargeDiagram,
  placeOf,
  recordWhile,
} from "./live-speed-pages";

const otherPeopleCount = 4;
/** The most messages about drawings that a person gets in a second, and that they send (RT-09.7). */
const mostReceivedPerSecond = 20;
const mostSentPerSecond = 10;
/** Messages that waited just before the first second and came in it. */
const lateMessages = 5;
const measuredMilliseconds = 10_000;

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
      await zoomToFullSizeWhilePresenting(page);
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
