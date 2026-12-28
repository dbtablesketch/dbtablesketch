import { expect, test } from "vitest";

import { DrawingPace } from "./drawing-pace.ts";

/** A page that is idle only when the test says so. */
function busyPage() {
  const waiting: (() => void)[] = [];
  return {
    waitForIdle: () => new Promise<void>((resolve) => waiting.push(resolve)),
    becomeIdle: () => waiting.splice(0).forEach((resolve) => resolve()),
    pauseCount: () => waiting.length,
  };
}

const nextTimer = () => new Promise((resolve) => setTimeout(resolve, 0));

test("PF-04.1 a pause of the drawing lasts until the page is idle", async () => {
  const page = busyPage();
  const pace = new DrawingPace(page.waitForIdle);
  let isOver = false;
  const pause = pace.pause().then(() => (isOver = true));
  await nextTimer();
  expect(isOver).toBe(false);
  page.becomeIdle();
  await pause;
  expect(isOver).toBe(true);
});

test("DM-01.6 a drawing that somebody waits for goes on without idle moments", async () => {
  const page = busyPage();
  const pace = new DrawingPace(page.waitForIdle);
  const pauseUnderWay = pace.pause();
  pace.hurry();
  await pauseUnderWay;
  await pace.pause();
  await pace.pause();
  // Only the first one asked for an idle moment, which never came.
  expect(page.pauseCount()).toBe(1);
});
