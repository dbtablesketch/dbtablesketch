// The frames of the landing page's team demo: two people change one diagram at the same moment.
// The first person adds a column to one table while the second drags the other, then adds a column
// to it. Movement is worked out here, step by step, so the relationship line stays on its tables.

import { type BoardPlace, easeInOut, movementStepMs, placeBetween } from "./demo-movement";

export type TeamDemoFrame = {
  durationMs: number;
  firstPointer: BoardPlace;
  secondPointer: BoardPlace;
  invoicesPlace: BoardPlace;
  /** Whether the first person has the customers table selected, and the second the invoices. */
  isCustomersSelected: boolean;
  isInvoicesSelected: boolean;
  hasNameColumn: boolean;
  hasTotalColumn: boolean;
  /** The column somebody has just added, marked for a moment. */
  changedColumn: "name" | "total" | null;
};

/** The board in its own coordinates; the invoices table moves within it. */
export const teamBoard = {
  width: 296,
  height: 350,
  customersTable: { left: 0, top: 16, width: 176 },
  invoicesWidth: 184,
};

const invoicesStart: BoardPlace = { left: 8, top: 158 };
const invoicesEnd: BoardPlace = { left: 88, top: 190 };

const startFrame: TeamDemoFrame = {
  durationMs: 600,
  firstPointer: { left: 214, top: 24 },
  secondPointer: { left: 220, top: 300 },
  invoicesPlace: invoicesStart,
  isCustomersSelected: false,
  isInvoicesSelected: false,
  hasNameColumn: false,
  hasTotalColumn: false,
  changedColumn: null,
};

type Places = Partial<Pick<TeamDemoFrame, "firstPointer" | "secondPointer" | "invoicesPlace">>;

function buildTeamDemoFrames(): TeamDemoFrame[] {
  const frames: TeamDemoFrame[] = [startFrame];
  const hold = (durationMs: number, changes: Partial<TeamDemoFrame> = {}) => {
    frames.push({ ...frames.at(-1)!, ...changes, durationMs });
  };
  /** Moves to the places in even steps; `changes` happen once `changeShare` of the way is done. */
  const move = (
    durationMs: number,
    places: Places,
    changes: Partial<TeamDemoFrame> = {},
    changeShare = 0,
  ) => {
    const start = frames.at(-1)!;
    const stepCount = Math.round(durationMs / movementStepMs);
    for (let step = 1; step <= stepCount; step += 1) {
      const share = easeInOut(step / stepCount);
      frames.push({
        ...start,
        ...(step / stepCount >= changeShare ? changes : {}),
        durationMs: movementStepMs,
        firstPointer: placeBetween(
          start.firstPointer,
          places.firstPointer ?? start.firstPointer,
          share,
        ),
        secondPointer: placeBetween(
          start.secondPointer,
          places.secondPointer ?? start.secondPointer,
          share,
        ),
        invoicesPlace: placeBetween(
          start.invoicesPlace,
          places.invoicesPlace ?? start.invoicesPlace,
          share,
        ),
      });
    }
  };

  // Each selects a table.
  move(700, { firstPointer: { left: 120, top: 34 } });
  hold(250, { isCustomersSelected: true });
  move(700, {
    firstPointer: { left: 104, top: 102 },
    secondPointer: { left: invoicesStart.left + 110, top: invoicesStart.top + 16 },
  });
  hold(350, { isInvoicesSelected: true });

  // At the same moment: the second person drags invoices, the first adds a column to customers.
  move(
    1700,
    {
      secondPointer: { left: invoicesEnd.left + 110, top: invoicesEnd.top + 16 },
      invoicesPlace: invoicesEnd,
    },
    { hasNameColumn: true, changedColumn: "name" },
    0.45,
  );
  hold(900);

  // The second person adds a column of their own, while the first looks on.
  move(
    800,
    {
      firstPointer: { left: 150, top: 84 },
      secondPointer: { left: invoicesEnd.left + 96, top: invoicesEnd.top + 130 },
    },
    { changedColumn: null },
  );
  hold(1300, { hasTotalColumn: true, changedColumn: "total" });
  hold(3000, { changedColumn: null });
  return frames;
}

export const teamDemoFrames: readonly TeamDemoFrame[] = buildTeamDemoFrames();
