// Drawing together while presenting (RT-09), as the canvas and the bar show it.
import type { PresentPerson } from "#lib/features/presence/present-people-list.ts";

import type { PlayClock, StrokeGlides } from "./drawing-glide.ts";
import type {
  DrawingColorName,
  DrawingStroke,
  LaserPoint,
  StrokeSize,
} from "./presentation-drawing.svelte.ts";

/** What the presentation bar needs for its toggle and for saying who shares. */
export type DrawingSharing = {
  /** Whether one's own drawings are shared. */
  isOn: boolean;
  onToggle: () => void;
  /** The others who share theirs now. */
  sharerNames: readonly string[];
  /** The server refused what goes over the bound of one person (RT-09.7). */
  tooManyDrawings: boolean;
};

/** What one tab of somebody else shares, in diagram units. */
export type PersonDrawings = {
  connectionId: string;
  person: Pick<PresentPerson, "userId" | "name" | "colorNumber">;
  strokes: readonly DrawingStroke[];
  /** The one being drawn now. */
  draftStroke: DrawingStroke | null;
  /** Which time of the person's own clock shows when; without one their times are the viewer's. */
  clock?: PlayClock;
  /** The strokes that are on their way to where they are, by id. */
  glides?: StrokeGlides;
  laserTrail: readonly LaserPoint[];
  laserColor: DrawingColorName;
  laserSize: StrokeSize;
};
