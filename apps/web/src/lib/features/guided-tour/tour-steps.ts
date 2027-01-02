// The steps of the guided tour (NV-10.4), in the order of a first diagram. A step names the control it
// points at by that control's `data-tour-stop`, so a test finds one that was moved and misses one that
// was removed.
import { tourMessages } from "#lib/i18n/tour-messages.ts";

/** The values of `data-tour-stop`. */
export type TourStop =
  | "tables"
  | "canvas"
  | "relationship"
  | "inspector"
  | "code"
  | "file-menu"
  | "issues"
  | "saving"
  | "sharing";

/** What the editor shows for a step; each editor opens it in its own way (`TourStage`). */
export type TourView = "tables" | "canvas" | "relationship" | "inspector" | "code" | "issues";

export type TourStep = {
  id: keyof typeof tourMessages.steps;
  stop: TourStop;
  /**
   * Pointed at while `stop` is not on the page: saving has no room on a narrow screen, and somebody may
   * delete every relationship.
   */
  standInStop?: TourStop;
  title: string;
  text: string;
  /** Opened before the step is shown, and put back as it was when the step is left. */
  show?: TourView;
  onlyOnServer?: boolean;
};

const words = tourMessages.steps;

const everyStep: readonly TourStep[] = [
  { id: "tables", stop: "tables", show: "tables", ...words.tables },
  { id: "canvas", stop: "canvas", show: "canvas", ...words.canvas },
  {
    id: "relationship",
    stop: "relationship",
    standInStop: "canvas",
    show: "relationship",
    ...words.relationship,
  },
  { id: "inspector", stop: "inspector", show: "inspector", ...words.inspector },
  { id: "code", stop: "code", show: "code", ...words.code },
  // An open menu keeps the focus, which the step needs, so these point at the menu's button.
  { id: "import", stop: "file-menu", ...words.import },
  { id: "export", stop: "file-menu", ...words.export },
  { id: "issues", stop: "issues", show: "issues", ...words.issues },
  { id: "saving", stop: "saving", standInStop: "file-menu", ...words.saving },
  { id: "sharing", stop: "sharing", onlyOnServer: true, ...words.sharing },
];

/** Nine steps, and sharing as the tenth on a server. */
export function tourSteps({ isOnServer }: { isOnServer: boolean }): readonly TourStep[] {
  return everyStep.filter((step) => isOnServer || !step.onlyOnServer);
}
