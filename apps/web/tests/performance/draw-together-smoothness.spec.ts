// How smooth drawing together looks to whoever watches (RT-09.9), how late it is (RT-09.10) and what it
// costs (RT-09.11), on the server build against the real binary, and in the design preview, which is only
// for the log. Each test prints all its numbers before it checks any.
import { expect as pageExpect, type Page, test as pageTest } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { chooseTool, othersDrawings, share } from "../server/draw-together-steps";
import { present, zoomToFullSizeWhilePresenting } from "../server/follow-steps";
import { connectPerson, keepMoving, makeCrowd } from "../server/presence-crowd-steps";
import { openForMemberAndAdmin, otherPointers, type SeveralPeople } from "../server/presence-steps";
import { expect, test } from "../server/server-fixture";
import { installFrameRecorder, measureRefresh } from "./canvas-speed-pages";
import {
  type Cost,
  costCells,
  costTitles,
  describeTable,
  drawTogetherBudget as budget,
  earlierStrokeCount,
  goRound,
  keepDrawing,
  keepGrowing,
  keepPointing,
  makeMessagesLate,
  measureCost,
  openCostMeter,
  penPlace,
  pointsPerMessage,
  seeDrawing,
  setSlowdown,
  smoothnessCells,
  smoothnessTitles,
  stopSharing,
  watchCells,
  watchDrawing,
  type WatchReport,
  watchTitles,
} from "./drawing-smoothness-pages";
import { budget as liveBudget, middleTable, openLargeDiagram, placeOf } from "./live-speed-pages";

const watchedMilliseconds = 4000;
const costMilliseconds = 2500;
const slowdowns = [1, 4];
const slowdownName = (slowdown: number) => (slowdown === 1 ? "" : `, ${slowdown} times slower`);

/** The same place of the diagram, at 100%. */
async function lookAtFullSize(page: Page): Promise<void> {
  await zoomToFullSizeWhilePresenting(page);
  await page.waitForTimeout(500);
}

/** The admin presents and shares, and the member, who watches, presents too. */
async function openWatched(people: SeveralPeople): Promise<{ drawer: Page; watcher: Page }> {
  const { adminPage: drawer } = await openForMemberAndAdmin(people);
  const watcher = people.page;
  for (const page of [drawer, watcher]) {
    await present(page);
    await lookAtFullSize(page);
  }
  await share(drawer);
  return { drawer, watcher };
}

const isSmooth = (report: WatchReport) =>
  report.movedFrameShare >= budget.movedFrameShare &&
  report.longestStopMilliseconds <= budget.longestStopMilliseconds &&
  report.trailDistancePixels <= budget.trailDistancePixels;

const isSoon = (report: WatchReport) =>
  report.middleDelayMilliseconds <= budget.middleDelayMilliseconds &&
  report.lateDelayMilliseconds <= budget.lateDelayMilliseconds;

/** Watches once more when the first time was not good enough. */
async function watchAgainUnless(
  isGood: (report: WatchReport) => boolean,
  watch: () => Promise<WatchReport>,
): Promise<WatchReport[]> {
  const reports: WatchReport[] = [];
  while (reports.length < budget.attempts && !reports.some(isGood)) {
    reports.push(await watch());
  }
  return reports;
}

const watchTable = (reportsByName: Record<string, WatchReport[]>) =>
  describeTable([
    watchTitles,
    ...Object.entries(reportsByName).flatMap(([name, reports]) =>
      reports.map((report, attempt) =>
        watchCells(attempt === 0 ? name : `${name}, once more`, report),
      ),
    ),
  ]);

test("RT-09.9 what somebody draws and points at moves without a stop for whoever watches, also with late messages", async ({
  page,
  request,
  browser,
  server,
}, testInfo) => {
  test.setTimeout(180_000);
  const setLate = await makeMessagesLate(page);
  const pages = await openWatched({ page, request, browser, server });

  const reportsByName: Record<string, WatchReport[]> = {};
  for (const isLate of [false, true]) {
    setLate(isLate);
    for (const thing of ["stroke", "laser"] as const) {
      const name = `${thing}${isLate ? ", messages up to 80 ms late" : ""}`;
      reportsByName[name] = await watchAgainUnless(isSmooth, () =>
        watchDrawing(pages, thing, watchedMilliseconds),
      );
    }
  }
  const table = watchTable(reportsByName);
  console.log(`What the watcher sees\n${table}`);
  await testInfo.attach("smoothness", { body: table, contentType: "text/plain" });

  for (const [name, reports] of Object.entries(reportsByName)) {
    const last = reports.at(-1)!;
    expect
      .soft(last.movedFrameShare, `${name}: frames that moved`)
      .toBeGreaterThanOrEqual(budget.movedFrameShare);
    expect
      .soft(last.longestStopMilliseconds, `${name}: longest stop`)
      .toBeLessThanOrEqual(budget.longestStopMilliseconds);
    expect
      .soft(last.trailDistancePixels, `${name}: the trail beside the true curve`)
      .toBeLessThanOrEqual(budget.trailDistancePixels);
  }
});

test("RT-09.10 what somebody draws and points at is soon on the other screen", async ({
  page,
  request,
  browser,
  server,
}, testInfo) => {
  test.setTimeout(180_000);
  const pages = await openWatched({ page, request, browser, server });

  const reportsByName: Record<string, WatchReport[]> = {};
  for (const thing of ["stroke", "laser"] as const) {
    reportsByName[thing] = await watchAgainUnless(isSoon, () =>
      watchDrawing(pages, thing, watchedMilliseconds),
    );
  }
  const table = watchTable(reportsByName);
  console.log(`From the pen to the other screen\n${table}`);
  await testInfo.attach("delay", { body: table, contentType: "text/plain" });

  for (const [name, reports] of Object.entries(reportsByName)) {
    const last = reports.at(-1)!;
    expect
      .soft(last.middleDelayMilliseconds, `${name}: the delay in the middle`)
      .toBeLessThanOrEqual(budget.middleDelayMilliseconds);
    expect
      .soft(last.lateDelayMilliseconds, `${name}: the delay of 95 of 100 places`)
      .toBeLessThanOrEqual(budget.lateDelayMilliseconds);
  }
});

test(`RT-09.11 five people drawing on ${liveBudget.tableCount} tables cost the watcher and the server little, however long a stroke is`, async ({
  page,
  request,
  browser,
  playwright,
  server,
}, testInfo) => {
  test.setTimeout(300_000);
  await page.addInitScript(installFrameRecorder);
  const { id, teamId, tables, adaPage } = await openLargeDiagram(
    { page, request, browser },
    server.origin,
    liveBudget.tableCount,
  );
  await adaPage.context().close();
  const people = await makeCrowd({ request, playwright }, server.origin, teamId, 5);
  const crowd = await Promise.all(people.map((person) => connectPerson(person, server.origin, id)));
  const center = placeOf(middleTable(tables.length));
  // The server takes drawings only from somebody who has said that they present.
  crowd.forEach((connection) => connection.tell({ is_presenting: true }));
  await present(page);
  await lookAtFullSize(page);
  await measureRefresh(page);
  const session = await openCostMeter(page);

  const move = (movingPeople: typeof crowd) =>
    keepMoving(movingPeople, (personNumber, step) => ({
      is_presenting: true,
      cursor: penPlace(center, personNumber, step * pointsPerMessage),
    }));
  const lasers = page.locator("[data-other-laser]");
  const drawings = othersDrawings(page);
  // Somebody who draws moves their pointer too.
  const cases = [
    {
      name: "nobody shares",
      begin: () => [],
      isThere: () => expect(drawings).toHaveCount(0),
    },
    {
      name: "five move their pointers",
      begin: () => [move(crowd)],
      isThere: () => expect(otherPointers(page)).toHaveCount(crowd.length),
    },
    {
      name: "five draw",
      begin: () => [move(crowd), keepDrawing(crowd, center)],
      isThere: () =>
        expect
          .poll(() => drawings.count())
          .toBeGreaterThanOrEqual(crowd.length * earlierStrokeCount),
    },
    {
      name: "five use the laser",
      begin: () => [move(crowd), keepPointing(crowd, center)],
      isThere: () => expect(lasers).toHaveCount(crowd.length),
    },
    ...[100, 3000].map((pointCount) => ({
      name: `a stroke of ${pointCount} points grows`,
      begin: () => [move(crowd.slice(0, 1)), keepGrowing(crowd[0]!, center, pointCount)],
      isThere: () => expect(drawings).toHaveCount(1),
    })),
  ];

  const costs = new Map<string, Cost>();
  const measureCase = async ({ name, begin, isThere }: (typeof cases)[number], more = "") => {
    const stops = begin();
    await isThere();
    for (const slowdown of slowdowns) {
      await setSlowdown(session, slowdown);
      await page.waitForTimeout(500);
      costs.set(
        `${name}${slowdownName(slowdown)}${more}`,
        await measureCost(
          page,
          session,
          () => page.waitForTimeout(costMilliseconds),
          server.processId(),
        ),
      );
    }
    await setSlowdown(session, 1);
    stops.forEach((stop) => stop());
    stopSharing(crowd);
    await expect(drawings).toHaveCount(0);
    await expect(lasers).toHaveCount(0);
  };
  for (const measuredCase of cases) {
    await measureCase(measuredCase);
  }
  const costOf = (name: string) => costs.get(name)!;
  const strokeCases = cases.slice(-2);
  const longOverShort = (more: string) => {
    const [shortStroke, longStroke] = strokeCases.map(({ name }) => costOf(`${name}${more}`));
    return longStroke!.taskMillisecondsPerFrame / shortStroke!.taskMillisecondsPerFrame;
  };
  const ratios = [longOverShort("")];
  // Measured once more when it misses, as the other limits: a frame costs about a millisecond here.
  while (ratios.length < budget.attempts && ratios.at(-1)! > budget.longStrokeFrameRatio) {
    const more = `, attempt ${ratios.length + 1}`;
    for (const strokeCase of strokeCases) {
      await measureCase(strokeCase, more);
    }
    ratios.push(longOverShort(more));
  }
  const table = describeTable([
    costTitles,
    ...[...costs].map(([name, cost]) => costCells(name, cost)),
  ]);
  console.log(`What drawing together costs\n${table}`);
  await testInfo.attach("cost", { body: table, contentType: "text/plain" });

  for (const { person, problems } of crowd) {
    expect(problems, person.name).toEqual([]);
  }
  const pointersBusy = costOf("five move their pointers").busyShare;
  for (const name of ["five draw", "five use the laser"]) {
    expect
      .soft((costOf(name).busyShare - pointersBusy) * 100, `${name}: points busier`)
      .toBeLessThanOrEqual(budget.busierPoints);
    expect
      .soft(costOf(name).serverCoreShare, `${name}: the server's share of a core`)
      .toBeLessThanOrEqual(budget.serverCoreShare);
  }
  expect
    .soft(
      ratios.at(-1)!,
      `a frame with the long stroke over one with the short stroke, measured: ${ratios.map((ratio) => ratio.toFixed(2)).join(", ")}`,
    )
    .toBeLessThanOrEqual(budget.longStrokeFrameRatio);
  crowd.forEach(({ leave }) => leave());
});

// Checks no limit: the owner looked at the preview, whose people are made up and need no server.
pageTest("the design preview of drawing together, for the log", async ({ page }, testInfo) => {
  pageTest.setTimeout(120_000);
  await page.addInitScript(installFrameRecorder);
  const session = await openCostMeter(page);
  const costLines: string[][] = [];
  const smoothnessLines: string[][] = [];
  const saraStroke = page.locator('[data-others-drawings="sara"] path[data-drawing="pen"]');
  const open = async (more: string) => {
    await page.goto(`${basePath}/d/online-shop?show=drawing-together${more}`);
    await pageExpect(saraStroke).toHaveCount(1);
    await measureRefresh(page);
  };

  for (const [name, more] of [
    ["others' drawings stand still", "&still"],
    ["others draw", ""],
  ] as const) {
    await open(more);
    for (const slowdown of slowdowns) {
      await setSlowdown(session, slowdown);
      await page.waitForTimeout(500);
      const cost = await measureCost(page, session, () => page.waitForTimeout(costMilliseconds));
      costLines.push(costCells(`${name}${slowdownName(slowdown)}`, cost));
    }
    await setSlowdown(session, 1);
  }

  await chooseTool(page, "Pen");
  const circle = { center: { x: 800, y: 450 }, radius: 150, roundMilliseconds: 2500 };
  for (const slowdown of slowdowns) {
    await setSlowdown(session, slowdown);
    await page.mouse.move(circle.center.x + circle.radius, circle.center.y);
    await page.mouse.down();
    const cost = await measureCost(page, session, () => goRound(page, circle, costMilliseconds));
    await page.mouse.up();
    costLines.push(costCells(`others and oneself draw${slowdownName(slowdown)}`, cost));
  }
  await setSlowdown(session, 1);

  smoothnessLines.push(
    smoothnessCells("Omar's laser", await seeDrawing(page, "laser", "omar", watchedMilliseconds)),
  );
  // Sara's stroke takes 6 seconds, and stands still for 3 before the next.
  await pageExpect
    .poll(async () => (await saraStroke.getAttribute("d"))?.length ?? Infinity, {
      timeout: 15_000,
      intervals: [100],
    })
    .toBeLessThan(300);
  smoothnessLines.push(
    smoothnessCells("Sara's stroke", await seeDrawing(page, "stroke", "sara", watchedMilliseconds)),
  );
  const table = [
    describeTable([smoothnessTitles, ...smoothnessLines]),
    describeTable([costTitles, ...costLines]),
  ].join("\n");
  console.log(`The design preview\n${table}`);
  await testInfo.attach("design-preview", { body: table, contentType: "text/plain" });
});
