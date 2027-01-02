// Which version is before the restore that an undo is of (RT-05.5).
import { expect, test } from "vitest";

import { RestoreSteps } from "./restore-steps.ts";

const label = "Restore version";

test("RT-05.5 each restore has the version tagged before it, through undo and redo", () => {
  const steps = new RestoreSteps();
  steps.restored("Before restoring One");
  steps.restored("Before restoring Two");
  expect(steps.versionBefore("undo", label)).toBe("Before restoring Two");
  expect(steps.versionBefore("undo", "Add table")).toBeUndefined();
  steps.turned("undo", "Add table");
  steps.turned("undo", label);
  expect(steps.versionBefore("undo", label)).toBe("Before restoring One");
  expect(steps.versionBefore("redo", label)).toBe("Before restoring Two");
  steps.turned("redo", label);
  steps.refused("undo", label);
  expect(steps.versionBefore("undo", label)).toBe("Before restoring One");
});

test("RT-05.5 a restore that tagged nothing names no version", () => {
  const steps = new RestoreSteps();
  steps.restored(null);
  expect(steps.versionBefore("undo", label)).toBeUndefined();
});
