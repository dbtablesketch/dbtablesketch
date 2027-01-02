// Who is offered after an `@` (DS-09.1), and when they are read (DS-09.2).
import { describe, expect, test, vi } from "vitest";

import { noConnection, settle } from "./discussions-under-test.ts";
import { findPeople, MentionChoice, typedMentionAt } from "./mention-choice.svelte.ts";
import { fieldTextOf, type FieldText } from "./mention-text.ts";
import { MentionablePeople } from "./mentionable-people.svelte.ts";

const people = ["Mia Example", "Emil", "Émile Zann", "Zoe Emil", "a@b"].map((name) => ({
  id: name,
  name,
}));
const typedField = (text: string): FieldText => ({ text, mentions: [] });
const namesOf = (found: readonly { name: string }[]) => found.map(({ name }) => name);

async function startChoice() {
  const readPeople = vi.fn(async () => people);
  const mentionable = new MentionablePeople(readPeople);
  const choice = new MentionChoice(mentionable);
  const type = (text: string) => choice.follow(typedField(text), text.length);
  return { choice, mentionable, readPeople, type };
}

describe("what is being typed", () => {
  test.each([
    ["@", 0, ""],
    ["Ask @mi", 4, "mi"],
    ["(@Mia Ex", 1, "Mia Ex"],
    ["first\n@m", 6, "m"],
    // A name can hold one.
    ["@a@b", 0, "a@b"],
  ])("DS-09.1 %j is a name after the @ at %i", (text, start, name) => {
    expect(typedMentionAt(typedField(text), text.length)).toEqual({
      start,
      end: text.length,
      name,
    });
  });

  test.each(["", "Mia", "mia@example", "@ mia", "@mia\nmore", `@${"m".repeat(200)}`])(
    "DS-09.1 %j is none",
    (text) => {
      expect(typedMentionAt(typedField(text), text.length)).toBeNull();
    },
  );

  test("DS-09.1 at a mention that was chosen none is typed", () => {
    const field = fieldTextOf("@{Emil}", people);
    expect(typedMentionAt(field, field.text.length)).toBeNull();
  });
});

test("DS-09.1 names that begin with it come first, without capitals and accents", () => {
  expect(namesOf(findPeople(people, "emil"))).toEqual(["Emil", "Émile Zann", "Zoe Emil"]);
  expect(namesOf(findPeople(people, "É"))).toEqual([
    "Emil",
    "Émile Zann",
    "Mia Example",
    "Zoe Emil",
  ]);
  expect(findPeople(people, "")).toHaveLength(people.length);
  expect(findPeople(people, "nobody")).toEqual([]);
});

describe("the list", () => {
  test("DS-09.1 the keys go through it and around, and more typing begins at its top", async () => {
    const { choice, type } = await startChoice();
    type("@e");
    await settle();
    expect(namesOf(choice.offered)).toEqual(["Emil", "Émile Zann", "Mia Example", "Zoe Emil"]);
    choice.move(1);
    expect(choice.activePerson?.name).toBe("Émile Zann");
    choice.move(-1);
    choice.move(-1);
    expect(choice.activePerson?.name).toBe("Zoe Emil");
    choice.move(1);
    expect(choice.activePerson?.name).toBe("Emil");
    choice.moveTo(2);
    type("@em");
    expect(choice.activePosition).toBe(0);
  });

  test("DS-09.1 it closes when nobody is found, and Escape closes it for this @ alone", async () => {
    const { choice, type } = await startChoice();
    type("@em");
    await settle();
    expect(choice.isOpen).toBe(true);
    type("@em and");
    expect(choice.isOpen).toBe(false);
    type("@em");
    choice.close();
    type("@emi");
    expect(choice.isOpen).toBe(false);
    type("@emi @");
    expect(choice.isOpen).toBe(true);
  });
});

describe("reading the people", () => {
  test("DS-09.1 they are read with the first @, once, and again after the panel was opened anew", async () => {
    const { mentionable, readPeople, type } = await startChoice();
    type("Hello");
    expect(readPeople).not.toHaveBeenCalled();
    type("@");
    type("@e");
    await settle();
    type("@em");
    expect(readPeople).toHaveBeenCalledTimes(1);
    mentionable.forget();
    type("@emi");
    expect(readPeople).toHaveBeenCalledTimes(2);
  });

  test("DS-09.1 without an answer nobody is offered, and the next letter asks again", async () => {
    const { choice, readPeople, type } = await startChoice();
    readPeople.mockRejectedValueOnce(noConnection());
    type("@");
    await settle();
    expect(choice.isOpen).toBe(false);
    type("@e");
    await settle();
    expect(choice.isOpen).toBe(true);
  });
});
