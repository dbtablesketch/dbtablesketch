// Putting typed code of an earlier page into the code of now (RT-06.2): it goes where it was typed,
// however much came and went around it, and never in the place of somebody else's.
import type { TextChange } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { allTypedTexts, changesBetween, placeKeptCode } from "./kept-code.ts";

const text = `Table users {
  id int [pk]
  email varchar(255) // é😀
}

Table orders {
  id int [pk]
  user_id int
}
`;

function applied(before: string, changes: readonly TextChange[]): string {
  let after = "";
  let position = 0;
  for (const { from, to, insert } of changes) {
    expect(from).toBeGreaterThanOrEqual(position);
    after += before.slice(position, from) + insert;
    position = to;
  }
  return after + before.slice(position);
}

/** The change that puts `insert` behind the first `found`. */
function typedBehind(found: string, insert: string): TextChange {
  const from = text.indexOf(found) + found.length;
  return { from, to: from, insert };
}

test("RT-06.2 code goes back to its lines when nothing changed", () => {
  const changes = [typedBehind("  user_id int", "\n  total int [")];
  expect(placeKeptCode({ text, changes }, text)).toEqual({ changes, unplacedTexts: [] });
});

test("RT-06.2 code finds its lines behind what others added, renamed and deleted", () => {
  const now = `// The shop 😀\n${text}`
    .replace("Table users", "Table people")
    .replace("  id int [pk]\n  user_id int", "  user_id int");
  const typed = "\n  total int [";
  const changes = [typedBehind("// é😀", " mail"), typedBehind("  user_id int", typed)];
  const placed = placeKeptCode({ text, changes }, now);
  expect(placed.unplacedTexts).toEqual([]);
  expect(applied(now, placed.changes)).toBe(
    now.replace("// é😀", "// é😀 mail").replace("  user_id int", `  user_id int${typed}`),
  );
});

test("RT-06.2 code in lines that another changed is told, and the rest goes back", () => {
  const now = text.replace("varchar(255)", "text");
  const from = text.indexOf("255");
  const changes = [
    { from, to: from + 3, insert: "90" },
    typedBehind("  user_id int", " [ref: > users."),
  ];
  const placed = placeKeptCode({ text, changes }, now);
  expect(placed.unplacedTexts).toEqual(["  email varchar(90) // é😀"]);
  expect(applied(now, placed.changes)).toBe(
    now.replace("  user_id int", "  user_id int [ref: > users."),
  );
});

test("RT-06.2 code typed in a table that another deleted is told", () => {
  const now = text.slice(0, text.indexOf("\nTable orders"));
  const changes = [typedBehind("  user_id int\n", "  total int [\n")];
  const placed = placeKeptCode({ text, changes }, now);
  expect(placed).toEqual({ changes: [], unplacedTexts: ["  total int ["] });
});

test("RT-06.2 what the server has after all is not made twice", () => {
  const changes = [typedBehind("  user_id int\n", "  total int\n")];
  const now = applied(text, changes);
  expect(placeKeptCode({ text, changes }, now)).toEqual({ changes: [], unplacedTexts: [] });
});

test("RT-06.2 a deletion that met another change is nobody's text", () => {
  const from = text.indexOf("  email");
  const to = text.indexOf("}\n\nTable orders");
  const now = text.replace("varchar(255)", "text");
  const changes = [{ from, to, insert: "" }];
  expect(placeKeptCode({ text, changes }, now)).toEqual({ changes: [], unplacedTexts: [] });
});

test("RT-06.2 every typed line is there for who may not change the code any more", () => {
  const changes = [typedBehind("// é😀", " mail"), typedBehind("  user_id int", "\n  total int [")];
  expect(allTypedTexts({ text, changes })).toEqual([
    "  email varchar(255) // é😀 mail",
    "  total int [",
  ]);
});

test("the changes between two texts make one of the other, whatever is in them", () => {
  const texts = ["", text, `${text}\n`, text.replace("😀", "😁"), text.replaceAll("id", "key")];
  for (const before of texts) {
    for (const after of texts) {
      expect(applied(before, changesBetween(before, after))).toBe(after);
    }
  }
});
