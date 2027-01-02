import { describe, expect, test } from "vitest";

import type { Dialect } from "../generated/Dialect";

import {
  driverOfDialect,
  encodeLinkText,
  linkStart,
  longestChatLinkLength,
  longestLinkLength,
  plainCharacters,
  writeLink,
} from "./link-rules";

const asciiCharacters = Array.from({ length: 128 }, (_, code) => String.fromCharCode(code));

/** The characters a rule names in words: "A to Z" is a range, the last word of others itself. */
function charactersNamed(inWords: string): string[] {
  const ranges = [...inWords.matchAll(/(\w) to (\w)/g)];
  if (ranges.length === 0) {
    return [inWords.slice(-1)];
  }
  return ranges.flatMap(([, first = "", last = ""]) =>
    asciiCharacters.filter((character) => character >= first && character <= last),
  );
}

describe("encoding a link's text", () => {
  test("AL-01.3 keeps exactly the characters the rules name in words", () => {
    const named = plainCharacters.flatMap(({ inWords }) => charactersNamed(inWords));
    const kept = asciiCharacters.filter((character) => encodeLinkText(character) === character);
    expect(kept.sort()).toEqual([...named].sort());
    expect(kept).toHaveLength(26 + 26 + 10 + 2);
  });

  test("AL-01.3 writes every other character as its bytes in UTF-8", () => {
    expect(encodeLinkText("a_b (c)\n")).toBe("a%5Fb%20%28c%29%0A");
    expect(encodeLinkText("é漢😀")).toBe("%C3%A9%E6%BC%A2%F0%9F%98%80");
  });

  test("AL-01.3 every text is decoded to itself", () => {
    const text = `${asciiCharacters.join("")} é 漢 😀 100%25`;
    expect(decodeURIComponent(encodeLinkText(text))).toBe(text);
  });
});

test("AL-01.2 a link has the app's address, the database before the # and then the text", () => {
  const starts = (Object.keys(driverOfDialect) as Dialect[]).map((dialect) =>
    linkStart("ddl", dialect, "https://example.com/app/"),
  );
  expect(starts.sort()).toEqual(
    ["mariadb", "mysql", "pgsql", "sqlite", "sqlsrv"].map(
      (driver) => `https://example.com/app/?driver=${driver}#ddl=`,
    ),
  );
  expect(writeLink("patch", "sqlite", "http://localhost:8080/?old=1#old", "{}")).toBe(
    "http://localhost:8080/?driver=sqlite#patch=%7B%7D",
  );
});

test("AL-01.4 a chat's link is shorter than one a program writes", () => {
  expect(longestChatLinkLength).toBe(8_000);
  expect(longestLinkLength).toBe(64_000);
});
