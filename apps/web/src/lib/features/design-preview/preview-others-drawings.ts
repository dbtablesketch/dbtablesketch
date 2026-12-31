// What the design preview's pretend people draw while they present (`?show=drawing-together`, RT-09.2):
// Sara goes round a table with the pen, Omar has the laser, and Lina joins and leaves again.
import { laserPlaceEveryMilliseconds } from "#lib/features/canvas-ui/presentation/drawing-sender.ts";
import type { PersonDrawings } from "#lib/features/canvas-ui/presentation/drawing-sharing.ts";
import {
  type DrawingStroke,
  laserTrailLifetime,
  type LaserPoint,
  type Point,
} from "#lib/features/canvas-ui/presentation/presentation-drawing.svelte.ts";
import type { PresentPerson } from "#lib/features/presence/present-people-list.ts";

/** How many drawings the pretend server takes from one person (RT-09.7). */
export const previewMostSharedDrawings = 10;

/** The moment `&still` shows: a stroke half drawn, and before Lina begins. */
export const previewStillMilliseconds = 3000;

const strokeMilliseconds = 6000;
const laserRoundMilliseconds = 5000;
const linaRoundMilliseconds = 16_000;
/** The time from one point of Sara's stroke to the next. */
const pointMilliseconds = strokeMilliseconds / 60;

/** A loop around `orders`, with the hand not quite steady. */
function penPoint(part: number): Point {
  const angle = part * 2 * Math.PI - Math.PI / 2;
  const unsteadiness = 1 + 0.03 * Math.sin(part * 23);
  return {
    x: 485 + Math.cos(angle) * 165 * unsteadiness,
    y: 185 + Math.sin(angle) * 150 * unsteadiness,
  };
}

function laserPoint(milliseconds: number): Point {
  const angle = (milliseconds * 2 * Math.PI) / laserRoundMilliseconds;
  return { x: 790 + Math.cos(angle) * 90, y: 480 + Math.sin(angle) * 50 };
}

function laserTrail(milliseconds: number): LaserPoint[] {
  // The next place too, since the dot is on its way there.
  const latest = Math.ceil(milliseconds / laserPlaceEveryMilliseconds);
  const pointCount = Math.ceil(laserTrailLifetime / laserPlaceEveryMilliseconds) + 1;
  return Array.from({ length: pointCount }, (_nothing, index) => {
    const time = (latest - pointCount + 1 + index) * laserPlaceEveryMilliseconds;
    return { ...laserPoint(time), time };
  });
}

/** What she drew before, which stays the same. */
const finishedStrokesOfSara: readonly DrawingStroke[] = [
  {
    id: "sara-box",
    tool: "box",
    color: "blue",
    width: 4,
    points: [
      { x: 25, y: 385 },
      { x: 285, y: 560 },
    ],
  },
  {
    id: "sara-arrow",
    tool: "arrow",
    color: "blue",
    width: 4,
    points: [
      { x: 300, y: 470 },
      { x: 350, y: 440 },
    ],
  },
  {
    id: "sara-text",
    tool: "text",
    color: "blue",
    width: 24,
    points: [{ x: 30, y: 575 }],
    text: "Is this\n<b>still</b> used?",
  },
];

function drawingsOfSara(milliseconds: number): Omit<PersonDrawings, "connectionId" | "person"> {
  const strokeTime = milliseconds % (strokeMilliseconds * 1.5);
  const drawnPart = Math.min(1, strokeTime / strokeMilliseconds);
  // The next point too, since the stroke is on its way there.
  const pointCount = Math.min(60, Math.floor(drawnPart * 60) + 2);
  const points = Array.from({ length: pointCount }, (_nothing, index) => penPoint(index / 60));
  const endsAt = milliseconds - strokeTime + (pointCount - 1) * pointMilliseconds;
  return {
    strokes: finishedStrokesOfSara,
    draftStroke: {
      id: "sara-pen",
      tool: "pen",
      color: "red",
      width: 4,
      points,
    },
    glides: new Map([
      [
        "sara-pen",
        {
          fromPoints: points.slice(0, -1),
          steps: [{ points, startsAt: endsAt - pointMilliseconds, endsAt }],
        },
      ],
    ]),
    laserTrail: [],
    laserColor: "red",
    laserSize: "thick",
  };
}

/** What each of them shares after so long; who shares nothing is not in it. */
export function previewOthersDrawings(
  milliseconds: number,
  people: readonly PresentPerson[],
): PersonDrawings[] {
  const nothing = {
    strokes: [],
    draftStroke: null,
    laserTrail: [],
    laserColor: "red",
    laserSize: "thick",
  } as const;
  const isLinaSharing = milliseconds % linaRoundMilliseconds > linaRoundMilliseconds / 2;
  return people.flatMap((person): PersonDrawings[] => {
    const whose = { connectionId: `connection-${person.userId}`, person };
    switch (person.userId) {
      case "sara":
        return [{ ...whose, ...drawingsOfSara(milliseconds) }];
      case "omar":
        return [
          { ...whose, ...nothing, laserTrail: laserTrail(milliseconds), laserColor: "green" },
        ];
      case "lina":
        return isLinaSharing
          ? [
              {
                ...whose,
                ...nothing,
                strokes: [
                  {
                    id: "lina-highlighter",
                    tool: "highlighter",
                    color: "amber",
                    width: 16,
                    points: [
                      { x: 380, y: 455 },
                      { x: 590, y: 455 },
                    ],
                  },
                ],
              },
            ]
          : [];
      default:
        return [];
    }
  });
}
