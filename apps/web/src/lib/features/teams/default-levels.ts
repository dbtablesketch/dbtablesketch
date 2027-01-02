// What a group can get on each new diagram of its team (TM-05.4), and how the page calls it.
import { peopleMessages } from "#lib/i18n/people-messages.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

export const defaultLevels: (AccessLevel | null)[] = [null, "view", "comment", "edit", "admin"];

export function defaultLevelName(level: AccessLevel | null): string {
  return level === null
    ? peopleMessages.teamGroups.noLevel
    : peopleMessages.manageAccess.levels[level];
}
