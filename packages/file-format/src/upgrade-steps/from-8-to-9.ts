// Format version 8 to 9 (2027-01-01, DM-12): `settings.locked` says that the diagram is locked
// against changes. No older diagram is.
import type { DocumentJson, UpgradeStep } from "./index";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const fromVersion8To9: UpgradeStep = {
  fromVersion: 8,
  summary: "settings.locked, whether the diagram is locked against changes; unlocked as before",
  upgrade: (document: DocumentJson) => {
    if (isRecord(document.settings)) {
      document.settings.locked = false;
    }
    return document;
  },
};
