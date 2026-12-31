// Pins that would cover each other are drawn as one (DS-13.4). Which ones depends on the zoom alone, so
// nothing jumps while the canvas is panned. Pure, no DOM.
import { pinHeight, pinWidth, type Box, type Place, type ShownPin } from "./pin-places.ts";

/**
 * The pins as they are drawn at this zoom, in their order. Each joins the first one before it that it
 * would cover, and stands where that one is.
 */
export function gatherPins(pins: readonly ShownPin[], zoom: number): ShownPin[] {
  const width = pinWidth / zoom;
  const height = pinHeight / zoom;
  const gathered: ShownPin[] = [];
  // Cells of the size of a pin hold one each, so only those around a pin can be covered by it.
  const positionsByCell = new Map<string, number>();
  for (const pin of pins) {
    const column = Math.floor(pin.x / width);
    const row = Math.floor(pin.y / height);
    let joinedPosition = Number.POSITIVE_INFINITY;
    for (const nearColumn of [column - 1, column, column + 1]) {
      for (const nearRow of [row - 1, row, row + 1]) {
        const position = positionsByCell.get(`${nearColumn} ${nearRow}`);
        const near = position === undefined ? undefined : gathered[position];
        if (
          position !== undefined &&
          near !== undefined &&
          Math.abs(near.x - pin.x) < width &&
          Math.abs(near.y - pin.y) < height
        ) {
          joinedPosition = Math.min(joinedPosition, position);
        }
      }
    }
    const joined = gathered[joinedPosition];
    if (joined === undefined) {
      positionsByCell.set(`${column} ${row}`, gathered.length);
      gathered.push(pin);
    } else {
      gathered[joinedPosition] = { ...joined, threads: [...joined.threads, ...pin.threads] };
    }
  }
  return gathered;
}

/** From this zoom on two pins do not cover each other; never for two at one spot. */
const partingZoom = (first: Place, second: Place): number =>
  Math.min(pinWidth / Math.abs(first.x - second.x), pinHeight / Math.abs(first.y - second.y));

/** Between the pins and the edge of the canvas, in pixels. */
const marginAroundPins = 60;
/** What the canvas rounds of its zoom must not bring them together again. */
const roomForRounding = 1.01;

/**
 * What the canvas has to show for gathered pins to part, in its own proportions: all of them where they
 * fit, or else the first ones. Null when they stay together at every zoom, and are to be listed. The
 * first spot is where they are drawn.
 */
export function areaWherePinsPart(
  spots: readonly Place[],
  canvas: { width: number; height: number },
  mostZoom: number,
): Box | null {
  const [drawnAt, ...others] = spots;
  if (drawnAt === undefined) {
    return null;
  }
  const firstParting = Math.min(...others.map((spot) => partingZoom(drawnAt, spot)));
  if (!(firstParting * roomForRounding <= mostZoom)) {
    return null;
  }
  let wholeParting = firstParting;
  for (const [position, spot] of spots.entries()) {
    for (const other of spots.slice(position + 1)) {
      const parting = partingZoom(spot, other);
      if (Number.isFinite(parting)) {
        wholeParting = Math.max(wholeParting, parting);
      }
    }
  }
  const across = spots.map(({ x }) => x);
  const down = spots.map(({ y }) => y);
  const [left, right] = [Math.min(...across), Math.max(...across)];
  const [top, bottom] = [Math.min(...down), Math.max(...down)];
  const fitting = Math.min(
    (canvas.width - 2 * marginAroundPins) / (right - left),
    (canvas.height - 2 * marginAroundPins) / (bottom - top),
  );
  const parting = Math.max(firstParting, Math.min(wholeParting, fitting)) * roomForRounding;
  const zoom = Math.min(mostZoom, parting);
  const width = canvas.width / zoom;
  const height = canvas.height / zoom;
  return { x: (left + right - width) / 2, y: (top + bottom - height) / 2, width, height };
}
