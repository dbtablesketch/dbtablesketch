// What of a long chat is sent (AI-09.4).
import { expect, test } from "vitest";

import { firstSentIndex, mostSentCharacters } from "./chat-window.ts";

const person = (text: string) => ({ author: "person" as const, text });
const assistant = (text: string) => ({ author: "assistant" as const, text });
const half = "a".repeat(mostSentCharacters / 2);

test("AI-09.4 a chat of up to 60,000 characters is sent whole, and one more leaves the oldest out", () => {
  expect(firstSentIndex([])).toBe(0);
  expect(firstSentIndex([person("One"), assistant("Yes."), person("Two")])).toBe(0);
  const filling = person("a".repeat(mostSentCharacters / 2 - 1));
  expect(firstSentIndex([filling, assistant(half), person("b")])).toBe(0);
  expect(firstSentIndex([filling, assistant(half), person("bb")])).toBe(2);
});

test("AI-09.4 only whole messages are sent, and an older short one does not take a left out one's place", () => {
  const messages = [person("Short"), person(half), assistant(half), person("Now")];
  // The answer fits and the question before it does not, and a chat begins with the person.
  expect(firstSentIndex(messages)).toBe(3);
});

test("AI-09.4 characters are counted as the server counts them", () => {
  const smiles = "\u{1F600}".repeat(mostSentCharacters / 2);
  expect(smiles).toHaveLength(mostSentCharacters);
  expect(firstSentIndex([person(smiles), assistant(smiles)])).toBe(0);
  expect(firstSentIndex([person(`${smiles}a`), assistant(smiles)])).toBe(2);
});

test("AI-09.4 a question without words is passed over", () => {
  expect(firstSentIndex([person(" "), assistant("Hello"), person("One")])).toBe(2);
});
