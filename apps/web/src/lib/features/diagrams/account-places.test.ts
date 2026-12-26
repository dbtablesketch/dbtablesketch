// Where a new diagram can go (DM-06.3) and which place's list the open diagram is in (NV-08), on
// fake lists.
import { expect, test, vi } from "vitest";

import {
  personalPlace,
  placeKey,
  placeOfTeam,
  sharedPlace,
  type AccountPlace,
} from "#lib/storage/account-place.ts";
import { StorageError, type DiagramSummary } from "#lib/storage/storage-adapter.ts";

import { listPlaceOfDiagram, readAccountPlaceChoices } from "./account-places.ts";

const teams = [
  { id: "blog", name: "Blog" },
  { id: "shop", name: "Shop" },
];
const listTeams = async () => teams;

test("DM-06.3 the place shown last is chosen first, and Personal when it is no team of the person", async () => {
  const firstTeamAfter = async (lastPlace: AccountPlace) =>
    (await readAccountPlaceChoices({ listTeams, lastPlace })).firstTeamId;
  expect(await firstTeamAfter(placeOfTeam("shop"))).toBe("shop");
  expect(await firstTeamAfter(placeOfTeam("left"))).toBeNull();
  expect(await firstTeamAfter(sharedPlace)).toBeNull();
  expect(await firstTeamAfter(personalPlace)).toBeNull();
});

/** A storage with these diagram ids by the place's key; any other team is not found. */
function storageWith(idsByPlace: Record<string, string[]>) {
  const asked: string[] = [];
  const list = async (place: AccountPlace = personalPlace): Promise<DiagramSummary[]> => {
    asked.push(placeKey(place));
    const diagramIds = idsByPlace[placeKey(place)];
    if (diagramIds === undefined) {
      throw new StorageError("not_found", "No team has this id.");
    }
    return diagramIds.map((id) => ({
      id,
      name: id,
      dialect: "mysql",
      tableCount: 1,
      savedAt: "2026-12-10T10:00:00Z",
    }));
  };
  return { storage: { list }, asked };
}

const idsOf = (summaries: DiagramSummary[]) => summaries.map(({ id }) => id);

test("NV-08.1 the place shown last answers alone when it has the diagram", async () => {
  const { storage, asked } = storageWith({ "team:shop": ["orders", "stock"] });
  const teamsAsked = vi.fn(listTeams);
  const summaries = await listPlaceOfDiagram(storage, "orders", {
    listTeams: teamsAsked,
    lastPlace: placeOfTeam("shop"),
  });
  expect(idsOf(summaries)).toEqual(["orders", "stock"]);
  expect(asked).toEqual(["team:shop"]);
  expect(teamsAsked).not.toHaveBeenCalled();
});

test("NV-08.1 a diagram opened by its address is found in the place it is in", async () => {
  const idsByPlace = {
    personal: ["notes"],
    "team:blog": ["posts"],
    "team:shop": ["orders", "stock"],
    shared: ["contacts"],
  };
  for (const [diagramId, expected] of [
    ["notes", ["notes"]],
    ["orders", ["orders", "stock"]],
    ["contacts", ["contacts"]],
    // A file nobody saved yet: the person's own diagrams.
    ["unsaved", ["notes"]],
  ] as const) {
    for (const lastPlace of [personalPlace, placeOfTeam("blog"), placeOfTeam("left")]) {
      const { storage } = storageWith(idsByPlace);
      const summaries = await listPlaceOfDiagram(storage, diagramId, { listTeams, lastPlace });
      expect(idsOf(summaries), `${diagramId} after ${placeKey(lastPlace)}`).toEqual(expected);
    }
  }
});

test("NV-08.1 a list that cannot be read is said, not taken for an empty place", async () => {
  const offline = new StorageError("offline", "No connection.");
  const storage = { list: () => Promise.reject(offline) };
  await expect(
    listPlaceOfDiagram(storage, "orders", { listTeams, lastPlace: placeOfTeam("shop") }),
  ).rejects.toBe(offline);
});
