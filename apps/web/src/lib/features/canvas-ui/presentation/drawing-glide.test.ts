// How what others draw is played (RT-09.2, RT-09.9, RT-09.10).
import { describe, expect, test } from "vitest";

import {
  glidingLaserTrail,
  glidingStroke,
  glidesTo,
  playAfterNews,
  playedUntil,
  type PlayState,
  playLateMilliseconds,
  unfinishedGlides,
} from "./drawing-glide.ts";
import type { DrawingStroke } from "./presentation-drawing.svelte.ts";

const strokeOf = (pointCount: number, changes: Partial<DrawingStroke> = {}): DrawingStroke => ({
  id: "first",
  tool: "pen",
  color: "red",
  width: 4,
  points: Array.from({ length: pointCount }, (_, index) => ({ x: index * 10, y: 0 })),
  ...changes,
});
const placesOf = ({ points }: DrawingStroke) => points.map(({ x }) => x);
const time = { startsAt: 1000, endsAt: 1100 };

describe("a stroke", () => {
  const glideFrom = (before: DrawingStroke | null, stroke: DrawingStroke) =>
    glidesTo([stroke], { strokes: before === null ? [] : [before], glides: new Map() }, time).get(
      "first",
    );

  test("RT-09.2 grows through its new points in the time they were drawn", () => {
    const stroke = strokeOf(4);
    const glide = glideFrom(strokeOf(2), stroke);
    expect(placesOf(glidingStroke(stroke, glide, 900))).toEqual([0, 10]);
    expect(placesOf(glidingStroke(stroke, glide, 1025))).toEqual([0, 10, 15]);
    expect(placesOf(glidingStroke(stroke, glide, 1050))).toEqual([0, 10, 20]);
    expect(glidingStroke(stroke, glide, 1100)).toBe(stroke);
  });

  test("RT-09.2 goes with all its points when it is moved", () => {
    const stroke = strokeOf(3);
    const points = stroke.points.map(({ x, y }) => ({ x: x - 100, y }));
    const glide = glideFrom({ ...stroke, points }, stroke);
    expect(placesOf(glidingStroke(stroke, glide, 1050))).toEqual([-50, -40, -30]);
  });

  test("RT-09.9 a short new one is drawn from its first point, and one that came back is there", () => {
    const drawn = strokeOf(5);
    expect(placesOf(glidingStroke(drawn, glideFrom(null, drawn), 1000))).toEqual([0]);
    expect(placesOf(glidingStroke(drawn, glideFrom(null, drawn), 1050))).toEqual([0, 10, 20]);
    for (const stroke of [strokeOf(100), strokeOf(2, { tool: "box" })]) {
      expect(glideFrom(null, stroke)).toBeUndefined();
    }
  });

  test("RT-09.9 goes on through what came meanwhile, and forgets what is over", () => {
    const [two, three, four] = [strokeOf(2), strokeOf(3), strokeOf(4)];
    const first = glidesTo([three], { strokes: [two], glides: new Map() }, time);
    const both = glidesTo(
      [four],
      { strokes: [three], glides: first },
      { startsAt: 1100, endsAt: 1200 },
    );
    expect(placesOf(glidingStroke(four, both.get("first"), 1050))).toEqual([0, 10, 15]);
    expect(placesOf(glidingStroke(four, both.get("first"), 1150))).toEqual([0, 10, 20, 25]);
    expect(unfinishedGlides(both, 1050)).toBe(both);
    const left = unfinishedGlides(both, 1100);
    expect(left.get("first")!.steps).toHaveLength(1);
    expect(placesOf(glidingStroke(four, left.get("first"), 1150))).toEqual([0, 10, 20, 25]);
    expect(unfinishedGlides(both, 1200).size).toBe(0);
  });
});

describe("a laser", () => {
  const places = (shownTime: number, times: number[]) =>
    glidingLaserTrail(
      times.map((placeTime, index) => ({ x: index * 10, y: 0, time: placeTime })),
      shownTime,
    ).map(({ x }) => x);

  test("RT-09.2 is at each place at its time, and between them before", () => {
    expect(places(100, [0, 100])).toEqual([0, 10]);
    expect(places(50, [0, 100])).toEqual([0, 5]);
    expect(places(125, [0, 100, 150])).toEqual([0, 10, 15]);
  });

  test("goes on from where it rested only when it did", () => {
    expect(places(1000 - playLateMilliseconds, [0, 1000])).toEqual([0]);
    expect(places(1000 - playLateMilliseconds / 2, [0, 1000])).toEqual([0, 5]);
  });
});

describe("the time that shows", () => {
  /** Watches each frame while a message that tells of the last 100 ms comes with each lateness. */
  function watch(latenesses: readonly number[], firstSentAt = 0) {
    const messages = latenesses.map((lateness, index) => {
      const at = firstSentAt + index * 100;
      return { at, comesAt: at + lateness };
    });
    let play: PlayState | null = null;
    let newestAt = -Infinity;
    const shownTimes: { now: number; shownTime: number }[] = [];
    for (let now = messages[0]!.comesAt; now < messages.at(-1)!.comesAt; now += 1) {
      for (const { at, comesAt } of messages) {
        if (comesAt === now) {
          const news = { at, strokesBefore: [], strokes: [], laserPlaceTimes: [], now };
          ({ play } = playAfterNews(play, news));
          newestAt = at;
        }
      }
      // Nothing shows that has not come.
      shownTimes.push({ now, shownTime: Math.min(newestAt, playedUntil(play!.clock, now)) });
    }
    return shownTimes;
  }

  function longestStop(shownTimes: readonly { now: number; shownTime: number }[]): number {
    let movedAt = shownTimes[0]!.now;
    let longest = 0;
    shownTimes.slice(1).forEach(({ now, shownTime }, index) => {
      if (shownTime > shownTimes[index]!.shownTime + 1e-6) {
        movedAt = now;
      }
      longest = Math.max(longest, now - movedAt);
    });
    return longest;
  }

  const lateUpTo80 = [0, 35, 80, 10, 60, 0, 75, 20, 45, 5, 80, 30, 0, 65, 15, 50];

  test("RT-09.9 goes on without a stop, also when messages come up to 80 ms late", () => {
    const evenly = watch(Array<number>(40).fill(20));
    expect(longestStop(evenly)).toBeLessThanOrEqual(1);
    const late = watch([...lateUpTo80, ...lateUpTo80, ...lateUpTo80].map((each) => each + 20));
    expect(longestStop(late)).toBeLessThanOrEqual(100);
    const known = late.filter(({ now }) => now > 1200);
    expect(longestStop(known)).toBeLessThanOrEqual(1);
  });

  test("RT-09.10 is always about as late, and no later than it has to be", () => {
    const behind = watch(Array<number>(40).fill(20)).map(({ now, shownTime }) => now - shownTime);
    expect(Math.max(...behind)).toBeLessThan(playLateMilliseconds + 21);
    const late = watch([...lateUpTo80, ...lateUpTo80, ...lateUpTo80]).filter(
      ({ now }) => now > 1500,
    );
    const lateBehind = late.map(({ now, shownTime }) => now - shownTime);
    expect(Math.max(...lateBehind) - Math.min(...lateBehind)).toBeLessThan(25);
  });

  test("RT-09.9 what a long gap held back is played from where it stopped, faster until it is there", () => {
    const heldBack = Array.from({ length: 10 }, (_, index) => 1000 - index * 100);
    const shownTimes = watch([
      ...Array<number>(20).fill(0),
      ...heldBack,
      ...Array<number>(40).fill(0),
    ]);
    const steps = shownTimes
      .slice(1)
      .map(({ shownTime }, index) => shownTime - shownTimes[index]!.shownTime);
    // Never back, and in no frame of 17 ms further than about 100 ms of drawing.
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThan(6);
    const last = shownTimes.at(-1)!;
    expect(last.now - last.shownTime).toBeLessThan(playLateMilliseconds + 150);
  });

  test("goes on at once after a rest", () => {
    const { play: before } = playAfterNews(null, {
      at: 0,
      strokesBefore: [],
      strokes: [],
      laserPlaceTimes: [0],
      now: 10,
    });
    const { play, strokesStartAt } = playAfterNews(before, {
      at: 5000,
      strokesBefore: [strokeOf(1)],
      strokes: [strokeOf(2)],
      laserPlaceTimes: [],
      now: 5010,
    });
    expect(strokesStartAt).toBe(5000 - playLateMilliseconds);
    expect(playedUntil(play.clock, 5010)).toBeCloseTo(strokesStartAt, 0);
    expect(playedUntil(play.clock, 5010 + playLateMilliseconds)).toBeCloseTo(5000, 0);
  });
});
