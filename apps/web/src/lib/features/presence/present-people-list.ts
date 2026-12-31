// Who else has the diagram open, as the editor shows them, out of what the server tells of every
// connection (RT-02.1 to RT-02.3). The order of joining gives each person a color, so `everybody`
// has the person themselves too (D3 and D8 of the presence plan).
import type { LiveAccess, LivePresentPerson } from "@dbtablesketch/core-protocol";

import { photoOf } from "#lib/server-api/person-photo.ts";

import { initials } from "./initials.ts";
import { personColorNumber } from "./person-colors.ts";
import { presenceMessages } from "./presence-messages.ts";

/** Somebody else, once however many tabs they have open. */
export type PresentPerson = {
  userId: string;
  /** Never empty. */
  name: string;
  initials: string;
  access: LiveAccess;
  isGuest: boolean;
  colorNumber: number;
  /** Where the person's photo is (AC-07); null or left out without one. */
  photoAddress?: string | null;
};

/** The pointer of one tab, in diagram units. */
export type OtherPointer = {
  connectionId: string;
  person: PresentPerson;
  x: number;
  y: number;
};

/** The cursor or the selection of one tab in the code, in the server's text of `revision`. */
export type OtherCodeSelection = {
  connectionId: string;
  person: PresentPerson;
  from: number;
  to: number;
  revision: number;
};

/** An object of the diagram and the others who have it selected. */
export type OtherSelection = {
  objectId: string;
  people: PresentPerson[];
};

/** The first tab of each person, in the order of joining. */
function firstTabs(everybody: readonly LivePresentPerson[]): LivePresentPerson[] {
  const tabsByUser = new Map<string, LivePresentPerson>();
  for (const tab of everybody) {
    if (!tabsByUser.has(tab.user_id)) {
      tabsByUser.set(tab.user_id, tab);
    }
  }
  return [...tabsByUser.values()];
}

/** The color of everybody who is here, the person themselves too, by their id. */
export const colorNumbersOf = (everybody: readonly LivePresentPerson[]): Map<string, number> =>
  new Map(firstTabs(everybody).map((tab, place) => [tab.user_id, personColorNumber(place)]));

/** Everybody but the person themselves, in the order of joining. */
export function listPresentPeople(
  everybody: readonly LivePresentPerson[],
  ownUserId: string,
): PresentPerson[] {
  return firstTabs(everybody)
    .map((tab, place) => ({
      userId: tab.user_id,
      name: tab.name.trim() === "" ? presenceMessages.somebody : tab.name,
      initials: initials(tab.name),
      access: tab.access,
      isGuest: tab.is_guest,
      colorNumber: personColorNumber(place),
      ...photoOf(tab.avatar_id),
    }))
    .filter((person) => person.userId !== ownUserId);
}

/** Who may change the diagram now, by name (RT-07.6). */
export function namesOfEditors(people: readonly PresentPerson[]): string[] {
  return people
    .filter(({ access }) => access === "edit" || access === "admin")
    .map(({ name }) => name);
}

function peopleById(people: readonly PresentPerson[]): Map<string, PresentPerson> {
  return new Map(people.map((person) => [person.userId, person]));
}

/** The pointers that are on the canvas, one for each tab of `people`. */
export function listOtherPointers(
  everybody: readonly LivePresentPerson[],
  people: readonly PresentPerson[],
): OtherPointer[] {
  const listedPeople = peopleById(people);
  return everybody.flatMap(({ connection_id: connectionId, user_id: userId, cursor }) => {
    const person = listedPeople.get(userId);
    return person === undefined || cursor === null ? [] : [{ connectionId, person, ...cursor }];
  });
}

/** Where `people` are in the code, for each tab that has it open. */
export function listOtherCodeSelections(
  everybody: readonly LivePresentPerson[],
  people: readonly PresentPerson[],
): OtherCodeSelection[] {
  const listedPeople = peopleById(people);
  return everybody.flatMap((tab) => {
    const { connection_id: connectionId, code_selection: range, code_revision: revision } = tab;
    const person = listedPeople.get(tab.user_id);
    return person === undefined || range === null || revision === null
      ? []
      : [{ connectionId, person, ...range, revision }];
  });
}

/** What `people` have selected; somebody who selected an object in two tabs is there once. */
export function listOtherSelections(
  everybody: readonly LivePresentPerson[],
  people: readonly PresentPerson[],
): OtherSelection[] {
  const listedPeople = peopleById(people);
  const selections = new Map<string, OtherSelection>();
  for (const { user_id: userId, selection: selectedIds } of everybody) {
    const person = listedPeople.get(userId);
    if (person === undefined) {
      continue;
    }
    for (const objectId of selectedIds) {
      const selection = selections.get(objectId) ?? { objectId, people: [] };
      if (!selection.people.includes(person)) {
        selection.people.push(person);
      }
      selections.set(objectId, selection);
    }
  }
  return [...selections.values()];
}
