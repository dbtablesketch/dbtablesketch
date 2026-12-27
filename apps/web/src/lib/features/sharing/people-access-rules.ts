// What the levels in Manage access mean together (TM-04.3, TM-04.5). The server works out the level
// a person really has; this says it of an entry whose change is on its way, and of people who have
// no entry of their own.
import type {
  AccessList,
  GroupAccess,
  GuestLevel,
  PersonAccess,
} from "#lib/server-api/access-client.ts";
import type { UserGroup } from "#lib/server-api/teams-client.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

/** Each includes the ones before it. */
export const levelsFromLowToHigh: AccessLevel[] = ["view", "comment", "edit", "admin"];

/** What a guest can be given (TM-06.1). */
export const guestLevels: GuestLevel[] = ["view", "comment"];

export function isHigher(level: AccessLevel, than: AccessLevel): boolean {
  return levelsFromLowToHigh.indexOf(level) > levelsFromLowToHigh.indexOf(than);
}

/** The group that gives a person the most, the first of the list when several do. */
export function highestGroupOf(
  userId: string,
  accessGroups: GroupAccess[],
  teamGroups: UserGroup[],
): GroupAccess | null {
  let highest: GroupAccess | null = null;
  for (const group of accessGroups) {
    const isInGroup =
      group.isEveryone ||
      teamGroups.some(({ id, memberUserIds }) => {
        return id === group.groupId && memberUserIds.includes(userId);
      });
    if (isInGroup && (highest === null || isHigher(group.level, highest.level))) {
      highest = group;
    }
  }
  return highest;
}

/** Somebody or a group in the list whose level can be changed. */
export type AccessEntry = ({ kind: "person" } & PersonAccess) | ({ kind: "group" } & GroupAccess);

/** Names the entry among people and groups alike. */
export function entryKeyOf(entry: AccessEntry): string {
  return `${entry.kind}-${entry.kind === "person" ? entry.userId : entry.groupId}`;
}

/** The level the entry itself gives, which is what its choice shows. */
export function givenLevelOf(entry: AccessEntry): AccessLevel {
  return entry.kind === "person" ? (entry.grantedLevel ?? entry.level) : entry.level;
}

export function levelsFor(entry: AccessEntry): AccessLevel[] {
  return entry.kind === "person" && entry.isGuest ? guestLevels : levelsFromLowToHigh;
}

/** The entry once it gives this level; a group that is known to give more still does. */
export function withGivenLevel(entry: AccessEntry, level: AccessLevel): AccessEntry {
  if (entry.kind === "group") {
    return { ...entry, level };
  }
  const isGroupHigher = entry.source.kind === "group" && isHigher(entry.level, level);
  return isGroupHigher
    ? { ...entry, grantedLevel: level }
    : { ...entry, grantedLevel: level, level, source: { kind: "grant" } };
}

/** The list with the entry at this level, or without it for null. */
export function withEntry(
  accessList: AccessList,
  entry: AccessEntry,
  level: AccessLevel | null,
): AccessList {
  const changedEntry = level === null ? null : withGivenLevel(entry, level);
  if (entry.kind === "group") {
    const groups = replaced(
      accessList.groups,
      ({ groupId }) => groupId === entry.groupId,
      changedEntry?.kind === "group" ? changedEntry : null,
    );
    return { ...accessList, groups: inNameOrder(groups) };
  }
  const people = replaced(
    accessList.people,
    ({ userId }) => userId === entry.userId,
    changedEntry?.kind === "person" ? changedEntry : null,
  );
  return { ...accessList, people: inNameOrder(people) };
}

/** The entries with the matching one replaced, added when there is none, or taken out for null. */
function replaced<Entry>(
  entries: Entry[],
  isMatch: (entry: Entry) => boolean,
  newEntry: Entry | null,
): Entry[] {
  const otherEntries = entries.filter((entry) => !isMatch(entry));
  return newEntry === null ? otherEntries : [...otherEntries, newEntry];
}

/** The order the server lists them in: Everyone first, then by name. */
function inNameOrder<Entry extends { name: string; isEveryone?: boolean }>(
  entries: Entry[],
): Entry[] {
  return entries.toSorted((left, right) => {
    if (left.isEveryone !== right.isEveryone) {
      return left.isEveryone ? -1 : 1;
    }
    const [leftName, rightName] = [left.name.toLowerCase(), right.name.toLowerCase()];
    return leftName < rightName ? -1 : leftName > rightName ? 1 : 0;
  });
}
