import { describe, expect, test } from "vitest";

import type { LivePresentPerson } from "@dbtablesketch/core-protocol";

import { initials, noNameSign } from "./initials.ts";
import { personColorNumber } from "./person-colors.ts";
import {
  listOtherPointers,
  listOtherSelections,
  listPresentPeople,
} from "./present-people-list.ts";
import { placeSelections } from "./selected-place.ts";

function tabOf(
  connectionId: string,
  userId: string,
  details: Partial<LivePresentPerson> = {},
): LivePresentPerson {
  return {
    connection_id: connectionId,
    user_id: userId,
    name: `${userId} Example`,
    access: "edit",
    is_guest: false,
    cursor: null,
    selection: [],
    code_selection: null,
    code_revision: null,
    view: null,
    ...details,
  };
}

const everybody = [
  tabOf("sara-1", "sara", { cursor: { x: 10, y: 20 }, selection: ["orders"] }),
  tabOf("own-1", "own", { cursor: { x: 1, y: 1 }, selection: ["users"] }),
  tabOf("sara-2", "sara", { cursor: { x: 30, y: 40 }, selection: ["orders", "users"] }),
  tabOf("omar-1", "omar", { name: " ", access: "view", is_guest: true, selection: ["orders"] }),
  tabOf("own-2", "own"),
];

describe("who else is here", () => {
  test("RT-02.1 somebody with two tabs is there once, and one's own tabs are not", () => {
    const people = listPresentPeople(everybody, "own");
    expect(people.map(({ userId }) => userId)).toEqual(["sara", "omar"]);
    expect(people[1]).toMatchObject({
      name: "Somebody",
      initials: noNameSign,
      access: "view",
      isGuest: true,
    });
  });

  test("RT-02.9 everybody sees a person in the same color, whoever looks", () => {
    const colorsSeenBy = (userId: string) =>
      Object.fromEntries(
        listPresentPeople(everybody, userId).map((person) => [person.userId, person.colorNumber]),
      );
    expect(colorsSeenBy("own")).toEqual({ sara: 1, omar: 3 });
    expect(colorsSeenBy("omar")).toEqual({ sara: 1, own: 2 });
  });

  test("RT-02.9 the ninth person has the first color again", () => {
    expect([0, 7, 8].map(personColorNumber)).toEqual([1, 8, 1]);
  });

  test("RT-02.2 every tab of another person with a pointer on the canvas has one", () => {
    const pointers = listOtherPointers(everybody, listPresentPeople(everybody, "own"));
    expect(pointers.map(({ connectionId, x, y }) => [connectionId, x, y])).toEqual([
      ["sara-1", 10, 20],
      ["sara-2", 30, 40],
    ]);
  });

  test("RT-02.3 an object lists each person who selected it once, and one not drawn is left out", () => {
    const selections = listOtherSelections(everybody, listPresentPeople(everybody, "own"));
    expect(
      selections.map(({ objectId, people }) => [objectId, people.map(({ userId }) => userId)]),
    ).toEqual([
      ["orders", ["sara", "omar"]],
      ["users", ["sara"]],
    ]);
    const place = { kind: "box", x: 0, y: 0, width: 10, height: 10 } as const;
    const placed = placeSelections(selections, (objectId) => (objectId === "users" ? place : null));
    expect(placed.map(({ objectId }) => objectId)).toEqual(["users"]);
  });
});

describe("the initials of a name", () => {
  test.each([
    ["Sara Example", "SE"],
    ["ada maria lovelace", "AL"],
    ["Finn", "F"],
    ["  Omar   Sample ", "OS"],
    ["E\u0301va Nagy", "E\u0301N"],
    ["Ana (Backend)", "AB"],
    ["王 小明", "王小"],
    ["👩‍💻 Kim", "👩‍💻K"],
    ["", noNameSign],
    ["   ", noNameSign],
  ])("RT-02.1 of %j are %j", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
