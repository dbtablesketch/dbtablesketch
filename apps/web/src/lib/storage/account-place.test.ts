// The place this browser remembers (DM-06.1) and what the server is asked with for each (DM-06.2).
import { describe, expect, test } from "vitest";

import {
  isSamePlace,
  personalPlace,
  placeOfTeam,
  placeQuery,
  rememberedPlace,
  rememberedPlaceKey,
  rememberPlace,
  sharedPlace,
} from "./account-place.ts";

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe("the remembered place", () => {
  test("DM-06.1 each place is read back as it was remembered", () => {
    const storage = memoryStorage();
    expect(rememberedPlace(storage)).toEqual(personalPlace);
    for (const place of [placeOfTeam("shop"), sharedPlace, personalPlace]) {
      rememberPlace(place, storage);
      expect(rememberedPlace(storage)).toEqual(place);
    }
  });

  test("DM-06.1 an unknown text and a blocked storage read as Personal", () => {
    for (const text of ["", "team:", "shop"]) {
      expect(rememberedPlace(memoryStorage({ [rememberedPlaceKey]: text }))).toEqual(personalPlace);
    }
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    const blockedStorage = { getItem: blocked, setItem: blocked };
    rememberPlace(sharedPlace, blockedStorage);
    expect(rememberedPlace(blockedStorage)).toEqual(personalPlace);
  });
});

test("DM-06.2 a place is asked for by its own parameter, and two teams are two places", () => {
  expect(placeQuery(personalPlace)).toBe("");
  expect(placeQuery(sharedPlace)).toBe("?shared=true");
  expect(placeQuery(placeOfTeam("a b"))).toBe("?team_id=a%20b");
  expect(isSamePlace(placeOfTeam("shop"), placeOfTeam("shop"))).toBe(true);
  expect(isSamePlace(placeOfTeam("shop"), placeOfTeam("blog"))).toBe(false);
  expect(placeOfTeam(null)).toEqual(personalPlace);
});
