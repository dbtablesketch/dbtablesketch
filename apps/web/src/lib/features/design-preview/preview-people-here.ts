// The design preview's pretend people at work on the online shop (`?show=people`, RT-02): three
// others, or eight with `?show=many-people`, as a server tells of them, with the person themselves
// last. Two of the pointers go round slowly.
import type { LivePresentPerson } from "@dbtablesketch/core-protocol";

export const previewOwnUserId = "ada";

/** Those who have the code or the docs in front of them, so there is no canvas of theirs to go to. */
export const previewPeopleElsewhere: readonly string[] = ["finn", "cleo"];

type PreviewPerson = Pick<LivePresentPerson, "user_id" | "name" | "access"> &
  Partial<Pick<LivePresentPerson, "is_guest" | "cursor" | "selection">>;

const threePeople: PreviewPerson[] = [
  {
    user_id: "sara",
    name: "Sara Example",
    access: "edit",
    cursor: { x: 480, y: 330 },
    selection: ["orders", "note-review-key"],
  },
  {
    user_id: "omar",
    name: "Omar Sample",
    access: "view",
    cursor: { x: 780, y: 330 },
    selection: ["orders", "order_items.product_id->products.id"],
  },
  {
    user_id: "lina",
    name: "Lina Guest",
    access: "comment",
    is_guest: true,
    cursor: { x: 190, y: 330 },
    selection: ["users.email", "supply"],
  },
];

const fiveMorePeople: PreviewPerson[] = [
  { user_id: "finn", name: "Finn", access: "admin" },
  { user_id: "nobody", name: "", access: "view" },
  { user_id: "bea", name: "Bea Member", access: "edit" },
  { user_id: "gus", name: "Gus Guest", access: "view", is_guest: true },
  { user_id: "cleo", name: "Cleo Example", access: "edit" },
];

const ownself: PreviewPerson = { user_id: previewOwnUserId, name: "Ada Admin", access: "admin" };

const roundMilliseconds = 12_000;
const roundRadius = 60;

/** The way of a pointer from its place after so long; the third one stands still. */
function movedCursor(cursor: { x: number; y: number }, index: number, milliseconds: number) {
  const direction = [1, -1, 0][index] ?? 0;
  const angle = (direction * milliseconds * 2 * Math.PI) / roundMilliseconds;
  return {
    x: cursor.x + Math.sin(angle) * roundRadius,
    y: cursor.y + (1 - Math.cos(angle)) * roundRadius,
  };
}

/** Everybody after so many milliseconds. */
export function previewEverybodyHere(
  milliseconds: number,
  hasManyPeople: boolean,
): LivePresentPerson[] {
  const others = hasManyPeople ? [...threePeople, ...fiveMorePeople] : threePeople;
  return [...others, ownself].map((person, index) => ({
    connection_id: `connection-${person.user_id}`,
    user_id: person.user_id,
    name: person.name,
    access: person.access,
    is_guest: person.is_guest ?? false,
    avatar_id: null,
    cursor: person.cursor ? movedCursor(person.cursor, index, milliseconds) : null,
    selection: person.selection ?? [],
    code_selection: null,
    code_revision: null,
    view: null,
    place: "canvas",
    is_presenting: false,
    following: null,
  }));
}
