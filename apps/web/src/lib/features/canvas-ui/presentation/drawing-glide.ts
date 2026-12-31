// How what somebody else draws is played (RT-09.9, D8 and D21 of the plan follow-and-draw-together).
// Each message says when it was sent on the clock of whoever draws, and what is in it shows a fixed time
// after it was drawn, a little longer than the time to the next message. So a stroke, a stroke that is
// moved and the laser go on without a stop also when a message is late. Everything here is worked out
// from the times alone, and the design preview uses it as well.
import type { PersonDrawings } from "./drawing-sharing.ts";
import type { DrawingStroke, LaserPoint, Point } from "./presentation-drawing.svelte.ts";

/**
 * How long after it was drawn something shows, beside the time that messages take: the 100 ms from one
 * message to the next, and what timers and frames need.
 */
export const playLateMilliseconds = 140;
/** The most that is added for messages of which some come later than others. */
export const mostUnevenMilliseconds = 150;
/** In about this time the clock comes to where it has to be, faster at first and then slower. */
const settleMilliseconds = 300;
/** The most it falls back by at once, so that it always goes on. */
const mostFallBackMilliseconds = 200;
/** By how many of the last messages it is told how late they come: about 3 seconds. */
const knownLatenessCount = 30;
/** A hand moves about 60 times a second, so this is the time that one point takes. */
const pointMilliseconds = 16;
/** A new stroke with more points than this was not drawn just now, but came back by an undo. */
const mostPointsJustDrawn = 24;

/** Which time of the clock of whoever draws shows when, on the viewer's clock. */
export type PlayClock = {
  /** On the viewer's clock. */
  startedAt: number;
  /** What showed then. */
  from: number;
  /** How much it catches up from then on; it falls back when that is below 0. */
  catchUp: number;
};

/** The time of whoever draws that shows now. It only ever goes on. */
export function playedUntil({ startedAt, from, catchUp }: PlayClock, now: number): number {
  const passed = Math.max(0, now - startedAt);
  return from + passed + catchUp * (1 - Math.exp(-passed / settleMilliseconds));
}

export type PlayState = {
  clock: PlayClock;
  /** The time of the newest message. */
  newestAt: number;
  /** For the last messages, the viewer's time when one came less the time it was sent. */
  latenesses: readonly number[];
};

export type PlayedNews = {
  /** When it was sent. */
  at: number;
  strokesBefore: readonly DrawingStroke[];
  strokes: readonly DrawingStroke[];
  /** When the laser was at its new places. */
  laserPlaceTimes: readonly number[];
  now: number;
};

/** The most points that any one stroke got. */
function mostNewPoints({ strokesBefore, strokes }: PlayedNews): number {
  const countsBefore = new Map(strokesBefore.map(({ id, points }) => [id, points.length]));
  return strokes.reduce((most, { id, points }) => {
    const countBefore = countsBefore.get(id);
    return countBefore === undefined ? most : Math.max(most, points.length - countBefore);
  }, 0);
}

/** How it is played once this news has come, and when what is new of the strokes began. */
export function playAfterNews(
  before: PlayState | null,
  news: PlayedNews,
): { play: PlayState; strokesStartAt: number } {
  const { at, laserPlaceTimes, now } = news;
  const latenesses = [...(before?.latenesses ?? []), now - at].slice(-knownLatenessCount);
  const least = Math.min(...latenesses);
  const uneven = Math.min(Math.max(...latenesses) - least, mostUnevenMilliseconds);
  const newestBefore = before?.newestAt ?? -Infinity;
  // Points have no times of their own: they are spread evenly over the time since the last message, but
  // not over a rest before them.
  const drawnFor = Math.max(playLateMilliseconds, mostNewPoints(news) * pointMilliseconds);
  const strokesStartAt = Math.max(newestBefore, at - drawnFor);
  const laserStartsAt = Math.min(at, ...laserPlaceTimes) - playLateMilliseconds;
  const newsStartsAt = Math.max(newestBefore, Math.min(strokesStartAt, laserStartsAt));

  // What came too late begins where the last one ended. Nothing showed between, so nobody sees that the
  // clock goes back.
  const from =
    before === null ? newsStartsAt : Math.min(playedUntil(before.clock, now), newsStartsAt);
  const wanted = now - least - uneven - playLateMilliseconds;
  const catchUp = Math.max(wanted - from, -mostFallBackMilliseconds);
  return {
    play: {
      clock: { startedAt: now, from, catchUp },
      newestAt: Math.max(newestBefore, at),
      latenesses,
    },
    strokesStartAt,
  };
}

/** The points a stroke has at a time. */
type StrokeStep = {
  points: readonly Point[];
  /** Until then it has the points of the step before. */
  startsAt: number;
  endsAt: number;
};

/** What a stroke has yet to do, on the clock of whoever draws. */
export type StrokeGlide = {
  /** The points it has before the first step. */
  fromPoints: readonly Point[];
  steps: readonly StrokeStep[];
};

/** The strokes that are on their way to where they are, by id. */
export type StrokeGlides = ReadonlyMap<string, StrokeGlide>;

function pointBetween(from: Point, to: Point, part: number): Point {
  return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
}

/** The points between two steps: it grows through its new ones, or goes with all of them. */
function pointsBetween(from: readonly Point[], to: readonly Point[], part: number): Point[] {
  if (from.length >= to.length) {
    return to.map((point, index) => pointBetween(from[index] ?? point, point, part));
  }
  const endIndex = from.length - 1 + (to.length - from.length) * part;
  const wholeIndex = Math.floor(endIndex);
  const points = to.slice(0, wholeIndex + 1);
  const last = to[wholeIndex];
  const next = to[wholeIndex + 1];
  if (last !== undefined && next !== undefined && endIndex > wholeIndex) {
    points.push(pointBetween(last, next, endIndex - wholeIndex));
  }
  return points;
}

/** The stroke as it shows at this time; the same object once it is where it goes. */
export function glidingStroke(
  stroke: DrawingStroke,
  glide: StrokeGlide | undefined,
  shownTime: number,
): DrawingStroke {
  const place = glide?.steps.findIndex(({ endsAt }) => shownTime < endsAt) ?? -1;
  const step = glide?.steps[place];
  if (glide === undefined || step === undefined) {
    return stroke;
  }
  const from = glide.steps[place - 1]?.points ?? glide.fromPoints;
  const { points, startsAt, endsAt } = step;
  const part = Math.max(0, (shownTime - startsAt) / (endsAt - startsAt));
  return { ...stroke, points: part === 0 ? [...from] : pointsBetween(from, points, part) };
}

/** How a stroke that is new comes: one drawn just now grows from its first point. */
function glideOfNew(
  { tool, points }: DrawingStroke,
  isOnTop: boolean,
  time: { startsAt: number; endsAt: number },
): StrokeGlide | undefined {
  const isByHand = tool === "pen" || tool === "highlighter";
  const isJustDrawn =
    isOnTop && isByHand && points.length > 1 && points.length <= mostPointsJustDrawn;
  return isJustDrawn ? { fromPoints: points.slice(0, 1), steps: [{ points, ...time }] } : undefined;
}

/** How a stroke that changed gets to where it is; undefined when it is just there. */
function glideOfChanged(
  stroke: DrawingStroke,
  before: DrawingStroke,
  glideBefore: StrokeGlide | undefined,
  time: { startsAt: number; endsAt: number },
): StrokeGlide | undefined {
  if (before.tool !== stroke.tool || before.points.length > stroke.points.length) {
    return undefined;
  }
  const { fromPoints, steps } = glideBefore ?? { fromPoints: before.points, steps: [] };
  return { fromPoints, steps: [...steps, { points: stroke.points, ...time }] };
}

/** The glides once `before` has become `strokes`, by what was drawn in this time. */
export function glidesTo(
  strokes: readonly DrawingStroke[],
  before: { strokes: readonly DrawingStroke[]; glides: StrokeGlides },
  time: { startsAt: number; endsAt: number },
): StrokeGlides {
  const strokesBefore = new Map(before.strokes.map((stroke) => [stroke.id, stroke]));
  const glides = new Map<string, StrokeGlide>();
  strokes.forEach((stroke, place) => {
    const strokeBefore = strokesBefore.get(stroke.id);
    const glideBefore = before.glides.get(stroke.id);
    let glide = glideBefore;
    if (strokeBefore === undefined) {
      glide = glideOfNew(stroke, place === strokes.length - 1, time);
    } else if (strokeBefore !== stroke) {
      glide = glideOfChanged(stroke, strokeBefore, glideBefore, time);
    }
    if (glide !== undefined) {
      glides.set(stroke.id, glide);
    }
  });
  return glides;
}

/** Without the steps that are over; the same map when none is. */
export function unfinishedGlides(glides: StrokeGlides, shownTime: number): StrokeGlides {
  const unfinished = new Map<string, StrokeGlide>();
  let isAnyOver = false;
  for (const [id, glide] of glides) {
    const steps = glide.steps.filter(({ endsAt }) => shownTime < endsAt);
    if (steps.length === glide.steps.length) {
      unfinished.set(id, glide);
      continue;
    }
    isAnyOver = true;
    const lastOver = glide.steps[glide.steps.length - steps.length - 1];
    if (steps.length > 0) {
      unfinished.set(id, { fromPoints: lastOver?.points ?? glide.fromPoints, steps });
    }
  }
  return isAnyOver ? unfinished : glides;
}

/** The laser's trail as far as its dot has come: it is at each place at that place's time. */
export function glidingLaserTrail(trail: readonly LaserPoint[], shownTime: number): LaserPoint[] {
  const shownTrail: LaserPoint[] = [];
  for (const [index, point] of trail.entries()) {
    const previous = trail[index - 1];
    if (previous === undefined || shownTime >= point.time) {
      shownTrail.push(point);
      continue;
    }
    // It may have rested at the place before.
    const startsAt = Math.max(previous.time, point.time - playLateMilliseconds);
    if (shownTime > startsAt) {
      const part = (shownTime - startsAt) / (point.time - startsAt);
      shownTrail.push({ ...pointBetween(previous, point, part), time: point.time });
    }
    break;
  }
  return shownTrail;
}

/** What one person shares as it shows, with the time of their clock by which the trail fades. */
export type ShownDrawings = PersonDrawings & { playedUntil: number };

const shownTimeOf = ({ clock }: PersonDrawings, now: number): number =>
  clock === undefined ? now : playedUntil(clock, now);

/** What one person shares, as it shows at this moment. */
export function glidingDrawings(drawings: PersonDrawings, now: number): ShownDrawings {
  const { strokes, draftStroke, laserTrail, glides } = drawings;
  const shownTime = shownTimeOf(drawings, now);
  const shown = (stroke: DrawingStroke) => glidingStroke(stroke, glides?.get(stroke.id), shownTime);
  return {
    ...drawings,
    strokes: glides === undefined || glides.size === 0 ? strokes : strokes.map(shown),
    draftStroke: draftStroke && shown(draftStroke),
    laserTrail: laserTrail.length < 2 ? laserTrail : glidingLaserTrail(laserTrail, shownTime),
    playedUntil: shownTime,
  };
}

/** The same with reduced motion: all of it is where it goes at once. */
export function jumpingDrawings(drawings: PersonDrawings, now: number): ShownDrawings {
  const newestLaserTime = drawings.laserTrail.at(-1)?.time ?? -Infinity;
  return { ...drawings, playedUntil: Math.max(shownTimeOf(drawings, now), newestLaserTime) };
}
