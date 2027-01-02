// Where an account's diagrams are on the server (DM-06): the person's own (Personal), a team's, or
// the ones somebody else shared with them. The dashboard shows one place at a time, and this browser
// remembers the one shown last, which is also where a new diagram is offered to go.

import { storageName } from "./storage-names.ts";

export type AccountPlace =
  | { readonly kind: "personal" }
  | { readonly kind: "team"; readonly teamId: string }
  | { readonly kind: "shared" };

/** Where a new diagram can go (DM-06.3): Personal and each team. */
export type AccountPlaceChoices = {
  /** Without teams there is nothing to ask. */
  readonly teams: readonly { readonly id: string; readonly name: string }[];
  /** The team chosen first; null for Personal. */
  readonly firstTeamId: string | null;
};

type RememberingStorage = Pick<Storage, "getItem" | "setItem">;

export const personalPlace: AccountPlace = { kind: "personal" };
export const sharedPlace: AccountPlace = { kind: "shared" };

/** Where this browser keeps the place used last (DM-06.1). */
export const rememberedPlaceKey = storageName("dbtablesketch:dashboard-place");

const teamKeyStart = "team:";

/** The team's place, or Personal for null. */
export function placeOfTeam(teamId: string | null): AccountPlace {
  return teamId === null ? personalPlace : { kind: "team", teamId };
}

/** One text for each place, for remembering and comparing it. */
export function placeKey(place: AccountPlace): string {
  return place.kind === "team" ? `${teamKeyStart}${place.teamId}` : place.kind;
}

export function isSamePlace(first: AccountPlace, second: AccountPlace): boolean {
  return placeKey(first) === placeKey(second);
}

/** What `/api/diagrams` is asked with for the place's list; empty for the person's own. */
export function placeQuery(place: AccountPlace): string {
  if (place.kind === "team") {
    return `?team_id=${encodeURIComponent(place.teamId)}`;
  }
  return place.kind === "shared" ? "?shared=true" : "";
}

function browserStorage(): RememberingStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function rememberPlace(place: AccountPlace, storage = browserStorage()): void {
  try {
    storage?.setItem(rememberedPlaceKey, placeKey(place));
  } catch {
    // Remembering is a convenience; a full or blocked storage is ignored.
  }
}

/** The place used last in this browser, which may be gone since; Personal when none is kept. */
export function rememberedPlace(storage = browserStorage()): AccountPlace {
  let key: string | null;
  try {
    key = storage?.getItem(rememberedPlaceKey) ?? null;
  } catch {
    return personalPlace;
  }
  if (key === sharedPlace.kind) {
    return sharedPlace;
  }
  const teamId = key?.startsWith(teamKeyStart) ? key.slice(teamKeyStart.length) : "";
  return teamId === "" ? personalPlace : placeOfTeam(teamId);
}
