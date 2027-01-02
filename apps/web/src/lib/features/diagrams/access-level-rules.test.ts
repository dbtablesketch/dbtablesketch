// What each level allows in the editor (TM-03.4).
import { expect, test } from "vitest";

import { allowedActionsOf } from "./access-level-rules.ts";

test.each([
  { level: "view", change: false, manageAccess: false },
  { level: "comment", change: false, manageAccess: false },
  { level: "edit", change: true, manageAccess: false },
  { level: "admin", change: true, manageAccess: true },
] as const)("TM-03.4 what $level allows", ({ level, change, manageAccess }) => {
  expect(allowedActionsOf(level)).toEqual({
    change,
    manageAccess,
    delete: manageAccess,
    makeCopy: true,
    export: true,
  });
});

test("TM-03.4 a diagram that is not on a server allows everything", () => {
  expect(allowedActionsOf(null)).toEqual({
    change: true,
    manageAccess: true,
    delete: true,
    makeCopy: true,
    export: true,
  });
});
