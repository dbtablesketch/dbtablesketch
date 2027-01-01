import { expect, test } from "vitest";

import {
  personalPlace,
  placeKey,
  placeOfTeam,
  type AccountPlace,
} from "#lib/storage/account-place.ts";

import { hasAnyDiagramElsewhere } from "./has-any-diagram.ts";

/** Lists one diagram in the places named, and notes which were asked. */
function placesWithDiagrams(...filledPlaces: string[]) {
  const asked: string[] = [];
  const listDashboard = async (place: AccountPlace) => {
    asked.push(placeKey(place));
    return filledPlaces.includes(placeKey(place)) ? [{}] : [];
  };
  return { asked, listDashboard };
}

const teams = [{ id: "shop" }, { id: "billing" }];

test("NV-10.1 every place but the empty one is asked before somebody counts as new", async () => {
  const { asked, listDashboard } = placesWithDiagrams();
  expect(
    await hasAnyDiagramElsewhere({ emptyPlace: placeOfTeam("shop"), teams, listDashboard }),
  ).toBe(false);
  expect(asked).toEqual(["personal", "shared", "team:billing"]);
});

test("NV-10.1 the first diagram found ends the search", async () => {
  const { asked, listDashboard } = placesWithDiagrams("shared", "team:shop");
  expect(await hasAnyDiagramElsewhere({ emptyPlace: personalPlace, teams, listDashboard })).toBe(
    true,
  );
  expect(asked).toEqual(["shared"]);
});

test("NV-10.1 a place that cannot be read leaves the question open", async () => {
  const listDashboard = async () => {
    throw new Error("The server did not answer.");
  };
  await expect(
    hasAnyDiagramElsewhere({ emptyPlace: personalPlace, teams, listDashboard }),
  ).rejects.toThrow("did not answer");
});
