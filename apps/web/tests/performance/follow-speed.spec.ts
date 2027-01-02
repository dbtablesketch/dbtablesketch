// Following somebody who pans the large diagram costs nobody their editor (RT-08.7), on the server build
// against the real binary, as in presence-speed.spec.ts: the page follows a person whose connection is
// made outside the browser. The measurement may be made once more when a task is too long.
import { connectPerson, keepMoving, makeCrowd } from "../server/presence-crowd-steps";
import { isPresence, peopleHere, recordLiveFrames } from "../server/presence-steps";
import { expect, test } from "../server/server-fixture";
import { type FrameReport, installFrameRecorder, measureRefresh } from "./canvas-speed-pages";
import { traceCollections } from "./garbage-collections";
import {
  budget,
  describeReport,
  middleTable,
  openLargeDiagram,
  placeOf,
  recordWhile,
} from "./live-speed-pages";

/** The most messages about the others that a person gets in a second, and that they send (RT-02.7). */
const mostReceivedPerSecond = 20;
const mostSentPerSecond = 10;
/** Messages that waited just before the first second and came in it. */
const lateMessages = 5;
const measuredMilliseconds = 10_000;

test(`RT-08.7 following somebody who pans ${budget.tableCount} tables makes no main-thread task over ${budget.longestTaskMilliseconds} ms, and sends no more than anybody`, async ({
  page,
  request,
  browser,
  playwright,
  server,
}, testInfo) => {
  test.setTimeout(240_000);
  await page.addInitScript(installFrameRecorder);
  const frames = recordLiveFrames(page);
  const { id, teamId, tables, adaPage } = await openLargeDiagram(
    { page, request, browser },
    server.origin,
    budget.tableCount,
  );
  await adaPage.context().close();
  const [person] = await makeCrowd({ request, playwright }, server.origin, teamId, 1);
  const leader = await connectPerson(person!, server.origin, id);
  const center = placeOf(middleTable(tables.length));
  // Round in 8 seconds, as fast as somebody pans, and a little nearer and further away.
  const stopMoving = keepMoving([leader], (_, step) => {
    const angle = (step * 2 * Math.PI) / 80;
    const width = 1500 + 150 * Math.sin(angle);
    const height = width * 0.6;
    return {
      view: {
        x: Math.round(center.x + Math.cos(angle) * 900 - width / 2),
        y: Math.round(center.y + Math.sin(angle) * 600 - height / 2),
        width: Math.round(width),
        height: Math.round(height),
      },
    };
  });
  await peopleHere(page)
    .getByRole("button", { name: `${person!.name}, editing` })
    .click();
  const frame = page.locator("[data-following-frame]");
  await expect(frame).toContainText(`Following ${person!.name}`);
  await page.waitForTimeout(1500);
  await measureRefresh(page);

  const attempts: FrameReport[] = [];
  const isWithinBudget = (report: FrameReport) =>
    report.longestTaskMilliseconds <= budget.longestTaskMilliseconds;
  while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
    const collectionTrace = await traceCollections(page);
    const startedAt = Date.now();
    const report = await recordWhile(page, () => page.waitForTimeout(measuredMilliseconds));
    const endedAt = Date.now();
    // Names the collections in a long task (#1485); no budget reads them.
    report.collections = await collectionTrace.stop(report.longTaskSpans);
    attempts.push(report);
    console.log(
      `${describeReport("Following somebody who pans", report)}, ${report.collections.join(" | ")}`,
    );

    const seconds = (endedAt - startedAt) / 1000;
    const meanwhile = frames.filter(
      (each) => isPresence(each) && each.at >= startedAt && each.at <= endedAt,
    );
    const sent = meanwhile.filter(({ isSent }) => isSent).length;
    const received = meanwhile.length - sent;
    console.log(`In ${seconds.toFixed(1)} s the page got ${received} messages and sent ${sent}`);
    expect(received).toBeLessThanOrEqual(seconds * mostReceivedPerSecond + lateMessages);
    expect(sent).toBeLessThanOrEqual(seconds * mostSentPerSecond + lateMessages);
    // The leader did move, and the page's own view with them.
    expect(received).toBeGreaterThan(seconds * 5);
    expect(sent).toBeGreaterThan(seconds);
  }
  await expect(frame).toBeVisible();
  await testInfo.attach("following", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  const last = attempts.at(-1)!;
  expect(isWithinBudget(last), describeReport("following", last)).toBe(true);
  expect(leader.problems).toEqual([]);
  stopMoving();
  leader.leave();
});
