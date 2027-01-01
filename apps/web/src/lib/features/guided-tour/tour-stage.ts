// What the tour asks of the editor it runs on: the design preview and the real editor each have one.
import type { TourView } from "./tour-steps.ts";

export type TourStage = {
  /** Opens what a step is about, and is done once it is where it stays. */
  show(view: TourView): Promise<void>;
  /** Puts the editor back as it was before `show`; does nothing when nothing was shown. */
  restore(): void;
};
