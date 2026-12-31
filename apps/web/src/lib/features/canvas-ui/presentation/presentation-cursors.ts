// The pointer over the canvas while presenting (CV-20.10): it looks like the chosen tool, on both
// canvases. The pen, the highlighter and the eraser are drawn from the icons of the bar's buttons
// (Lucide, ISC license), dark with a light edge, so they show on every table and in both themes.
import type { PresentationDrawing, PresentationTool } from "./presentation-drawing.svelte.ts";

type DrawnCursor = {
  /** The outlines of the icon, in its box of 24 by 24. */
  outlines: string[];
  /** The point of the icon that draws or erases. */
  tip: { x: number; y: number };
};

const cursorSize = 24;

const pen: DrawnCursor = {
  outlines: [
    "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
  ],
  tip: { x: 2, y: 22 },
};
const highlighter: DrawnCursor = {
  outlines: ["m9 11-6 6v3h9l3-3", "m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"],
  tip: { x: 3, y: 20 },
};
const eraser: DrawnCursor = {
  outlines: [
    "M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21",
    "m5.082 11.09 8.828 8.828",
  ],
  tip: { x: 7, y: 20 },
};

/** The icon as a CSS cursor, with a crosshair where the browser cannot show it. */
function cssCursor({ outlines, tip }: DrawnCursor): string {
  const drawnTwice = [
    { color: "#fff", width: 4 },
    { color: "#111", width: 2 },
  ].map(
    ({ color, width }) =>
      `<g stroke="${color}" stroke-width="${width}">${outlines.map((outline) => `<path d="${outline}"/>`).join("")}</g>`,
  );
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${cursorSize}" height="${cursorSize}" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">${drawnTwice.join("")}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(drawing)}") ${tip.x} ${tip.y}, crosshair`;
}

/** The value of `cursor` for each tool. The laser's own dot stands in for the pointer. */
export const presentationCursors: Record<PresentationTool, string> = {
  pan: "grab",
  move: "default",
  pen: cssCursor(pen),
  highlighter: cssCursor(highlighter),
  laser: "none",
  arrow: "crosshair",
  box: "crosshair",
  text: "text",
  eraser: cssCursor(eraser),
};

/** The pointer now: with Move, a drawing under it can be taken (CV-20.12). */
export function presentationCursorOf({ tool, isOverStroke }: PresentationDrawing): string {
  return tool === "move" && isOverStroke ? "move" : presentationCursors[tool];
}
