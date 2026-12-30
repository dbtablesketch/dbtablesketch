// How what somebody else draws gets from one place to the next (D8 of the plan
// follow-and-draw-together). Places come ten times a second, so the end of a stroke, a stroke that is
// moved and the laser glide between them, as the others' pointers do (RT-02.9), for as long as it takes
// the next place to come. Everything here is worked out from the time alone.
import type { PersonDrawings } from "./drawing-sharing.ts";
import type { DrawingStroke, LaserPoint, Point } from "./presentation-drawing.svelte.ts";

/** The time from one place to the next. */
export const glideMilliseconds = 100;

/** What a stroke has yet to do since `startedAt`. */
export type StrokeGlide = { startedAt: number } & (
  | {
      kind: "grow";
      /** The point its end was at; between two points it is a fraction. */
      fromIndex: number;
    }
  | {
      kind: "shift";
      /** Where its points were, as many as it has. */
      fromPoints: readonly Point[];
    }
);

/** The strokes that are on their way to where they are, by id. */
export type StrokeGlides = ReadonlyMap<string, StrokeGlide>;

function pointBetween(from: Point, to: Point, part: number): Point {
  return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
}

const partSince = (startedAt: number, now: number): number =>
  Math.max(0, Math.min(1, (now - startedAt) / glideMilliseconds));

const isGliding = ({ startedAt }: StrokeGlide, now: number): boolean =>
  partSince(startedAt, now) < 1;

/** Which of its points the end of a stroke is at. */
function shownEndIndex(stroke: DrawingStroke, glide: StrokeGlide | undefined, now: number): number {
  const lastIndex = stroke.points.length - 1;
  return glide?.kind === "grow"
    ? glide.fromIndex + (lastIndex - glide.fromIndex) * partSince(glide.startedAt, now)
    : lastIndex;
}

/** The stroke as it shows at this moment; the same object once it is where it goes. */
export function glidingStroke(
  stroke: DrawingStroke,
  glide: StrokeGlide | undefined,
  now: number,
): DrawingStroke {
  if (glide === undefined || !isGliding(glide, now)) {
    return stroke;
  }
  if (glide.kind === "shift") {
    const part = partSince(glide.startedAt, now);
    const points = stroke.points.map((point, index) =>
      pointBetween(glide.fromPoints[index] ?? point, point, part),
    );
    return { ...stroke, points };
  }
  const endIndex = shownEndIndex(stroke, glide, now);
  const wholeIndex = Math.floor(endIndex);
  const points = stroke.points.slice(0, wholeIndex + 1);
  const from = stroke.points[wholeIndex];
  const to = stroke.points[wholeIndex + 1];
  if (from !== undefined && to !== undefined && endIndex > wholeIndex) {
    points.push(pointBetween(from, to, endIndex - wholeIndex));
  }
  return { ...stroke, points };
}

/** How the changed stroke gets from where it shows to where it is; undefined when it is just there. */
function glideTo(
  stroke: DrawingStroke,
  before: DrawingStroke,
  glideBefore: StrokeGlide | undefined,
  now: number,
): StrokeGlide | undefined {
  if (before.tool !== stroke.tool || before.points.length > stroke.points.length) {
    return undefined;
  }
  return before.points.length < stroke.points.length
    ? { kind: "grow", startedAt: now, fromIndex: shownEndIndex(before, glideBefore, now) }
    : {
        kind: "shift",
        startedAt: now,
        fromPoints: glidingStroke(before, glideBefore, now).points,
      };
}

/** The glides once `before` has become `strokes`. A stroke that is new is just there. */
export function glidesTo(
  strokes: readonly DrawingStroke[],
  before: { strokes: readonly DrawingStroke[]; glides: StrokeGlides },
  now: number,
): StrokeGlides {
  const strokesBefore = new Map(before.strokes.map((stroke) => [stroke.id, stroke]));
  const glides = new Map<string, StrokeGlide>();
  for (const stroke of strokes) {
    const strokeBefore = strokesBefore.get(stroke.id);
    const glideBefore = before.glides.get(stroke.id);
    const glide =
      strokeBefore === undefined || strokeBefore === stroke
        ? glideBefore
        : glideTo(stroke, strokeBefore, glideBefore, now);
    if (glide !== undefined) {
      glides.set(stroke.id, glide);
    }
  }
  return glides;
}

export const unfinishedGlides = (glides: StrokeGlides, now: number): StrokeGlides =>
  new Map([...glides].filter(([, glide]) => isGliding(glide, now)));

/** The laser's trail as far as its dot has come: it goes to each place from when that one came. */
export function glidingLaserTrail(trail: readonly LaserPoint[], now: number): LaserPoint[] {
  const shownTrail: LaserPoint[] = [];
  for (const [index, point] of trail.entries()) {
    const previous = trail[index - 1];
    if (previous === undefined) {
      shownTrail.push(point);
      continue;
    }
    const startsAt = Math.max(point.time, previous.time + glideMilliseconds);
    const endsAt = point.time + glideMilliseconds;
    if (now >= endsAt) {
      shownTrail.push(point);
      continue;
    }
    if (now > startsAt) {
      const part = (now - startsAt) / (endsAt - startsAt);
      shownTrail.push({ ...pointBetween(previous, point, part), time: point.time });
    }
    break;
  }
  return shownTrail;
}

/** What one person shares, as it shows at this moment. */
export function glidingDrawings(drawings: PersonDrawings, now: number): PersonDrawings {
  const { strokes, draftStroke, laserTrail, glides } = drawings;
  const shown = (stroke: DrawingStroke) => glidingStroke(stroke, glides?.get(stroke.id), now);
  return {
    ...drawings,
    strokes: glides === undefined || glides.size === 0 ? strokes : strokes.map(shown),
    draftStroke: draftStroke && shown(draftStroke),
    laserTrail: laserTrail.length < 2 ? laserTrail : glidingLaserTrail(laserTrail, now),
  };
}
