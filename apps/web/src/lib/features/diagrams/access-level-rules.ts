// What a person's level lets them do with a diagram in the editor (TM-03.4, rows A1 to A4 of D24).
// The server decides; the editor only leaves out what it would refuse.
import type { AccessLevel } from "#lib/storage/server-storage.ts";

export type AllowedActions = {
  /** Every edit, Save, tagging and restoring a version, Import. */
  change: boolean;
  /** Manage access, and private or public. */
  manageAccess: boolean;
  delete: boolean;
  makeCopy: boolean;
  export: boolean;
};

/** Null is a diagram that is not on a server, which allows everything. */
export function allowedActionsOf(level: AccessLevel | null): AllowedActions {
  return {
    change: level === null || level === "edit" || level === "admin",
    manageAccess: level === null || level === "admin",
    delete: level === null || level === "admin",
    makeCopy: true,
    export: true,
  };
}
