import { describe, expect, test } from "vitest";

import { initials, noNameSign } from "./initials.ts";
import { personColorNumber } from "./person-colors.ts";
import { tabOf } from "./person-tab-steps.ts";
import { presenceMessages } from "./presence-messages.ts";
import {
  listOtherPointers,
  listOtherSelections,
  listPresentPeople,
  namesOfEditors,
} from "./present-people-list.ts";
import { placeSelections } from "./selected-place.ts";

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

  test("AC-07.6 who has a photo is there with its address, and who has none without one", () => {
    const people = listPresentPeople(
      [tabOf("sara-1", "sara", { avatar_id: "a1" }), tabOf("omar-1", "omar")],
      "own",
    );
    expect(people[0]?.photoAddress).toBe("/api/avatars/a1");
    expect(people[1]).not.toHaveProperty("photoAddress");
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

test("RT-07.6 only those who may change the diagram are said to edit it", () => {
  const tabs = [
    tabOf("sara-1", "sara", { name: "Sara", access: "view" }),
    tabOf("omar-1", "omar", { name: "Omar" }),
    tabOf("bea-1", "bea", { name: "Bea", access: "comment" }),
    tabOf("ada-1", "ada", { name: "Ada", access: "admin" }),
  ];
  expect(namesOfEditors(listPresentPeople(tabs, "own"))).toEqual(["Omar", "Ada"]);
});

test("RT-07.6 the sentence names one, two, or one and how many others", () => {
  const { areEditing } = presenceMessages;
  expect(areEditing(["Omar"])).toBe("Omar is editing this diagram.");
  expect(areEditing(["Omar", "Sara"])).toBe("Omar and Sara are editing this diagram.");
  expect(areEditing(["Omar", "Sara", "Bea", "Ada"])).toBe(
    "Omar and 3 others are editing this diagram.",
  );
});
