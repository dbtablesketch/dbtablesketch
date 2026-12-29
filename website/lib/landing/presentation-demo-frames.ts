// The frames of the landing page's presentation demo: somebody explains the orders table of the
// Online shop template with the tools of presentation mode. Places are in the pixels of the
// screenshot behind it (`public/landing/stage-*.webp`, a window of 1440 by 860).
import { type BoardPlace, easeInOut, movementStepMs, placeBetween } from "./demo-movement";

export type PresentationTool = "laser" | "box" | "arrow" | "text" | "highlighter";

export type PresentationFrame = {
  durationMs: number;
  tool: PresentationTool;
  pointer: BoardPlace;
  /** Where the laser has just been, oldest first; empty with any other tool. */
  laserTrail: readonly BoardPlace[];
  /** How much of each drawing is on the screen, from 0 to 1. */
  boxShare: number;
  arrowShare: number;
  textShare: number;
  highlightShare: number;
};

export const presentationStage = { width: 1440, height: 860 };

export const presentationDrawings = {
  box: { left: 634, top: 68, width: 166, height: 176 },
  arrow: { start: { left: 852, top: 392 }, end: { left: 808, top: 214 } },
  text: { left: 610, top: 424, content: "Every checkout starts here" },
  highlight: { start: { left: 892, top: 149 }, end: { left: 1026, top: 149 } },
};

const trailLength = 9;

const startFrame: PresentationFrame = {
  durationMs: 500,
  tool: "laser",
  pointer: { left: 470, top: 330 },
  laserTrail: [],
  boxShare: 0,
  arrowShare: 0,
  textShare: 0,
  highlightShare: 0,
};

type DrawnShare = "boxShare" | "arrowShare" | "textShare" | "highlightShare";

function buildPresentationFrames(): PresentationFrame[] {
  const frames: PresentationFrame[] = [startFrame];
  const hold = (durationMs: number, changes: Partial<PresentationFrame> = {}) => {
    frames.push({ ...frames.at(-1)!, laserTrail: [], ...changes, durationMs });
  };
  /** Moves the pointer, and draws `drawnShare` along the way when it is given. */
  const move = (durationMs: number, pointer: BoardPlace, drawnShare?: DrawnShare) => {
    const start = frames.at(-1)!;
    const stepCount = Math.round(durationMs / movementStepMs);
    for (let step = 1; step <= stepCount; step += 1) {
      const share = easeInOut(step / stepCount);
      const previous = frames.at(-1)!;
      frames.push({
        ...start,
        ...(drawnShare ? { [drawnShare]: share } : {}),
        durationMs: movementStepMs,
        pointer: placeBetween(start.pointer, pointer, share),
        laserTrail:
          start.tool === "laser"
            ? [...previous.laserTrail, previous.pointer].slice(-trailLength)
            : [],
      });
    }
  };

  const { box, arrow, text, highlight } = presentationDrawings;

  // The laser follows the way from the customers to the orders.
  move(800, { left: 480, top: 130 });
  move(700, { left: 700, top: 130 });
  move(450, { left: 740, top: 190 });
  hold(350);

  hold(300, { tool: "box" });
  move(400, { left: box.left, top: box.top });
  move(800, { left: box.left + box.width, top: box.top + box.height }, "boxShare");
  hold(300, { tool: "arrow" });
  move(450, arrow.start);
  move(550, arrow.end, "arrowShare");
  hold(300, { tool: "text" });
  move(500, { left: text.left, top: text.top });
  move(1300, { left: text.left, top: text.top }, "textShare");
  hold(300, { tool: "highlighter" });
  move(600, highlight.start);
  move(700, highlight.end, "highlightShare");
  hold(3200);
  return frames;
}

export const presentationFrames: readonly PresentationFrame[] = buildPresentationFrames();
