// The place the dashboard's state shows (DM-06.1), on a fake server client.
import { expect, test } from "vitest";

import {
  personalPlace,
  placeKey,
  placeOfTeam,
  rememberedPlaceKey,
  sharedPlace,
  type AccountPlace,
} from "#lib/storage/account-place.ts";
import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import { DashboardState, type DashboardClient } from "./dashboard-state.svelte.ts";

const shop = placeOfTeam("shop");
const blog = placeOfTeam("blog");

function diagram(id: string): DashboardDiagram {
  return {
    id,
    name: id,
    description: "",
    dialect: "mysql",
    tableCount: 1,
    editedAt: "2026-12-10T10:00:00Z",
    createdAt: "2026-12-01T10:00:00Z",
    thumbnailRevision: null,
    isFavorite: false,
    visibility: "private",
    access: "admin",
    folderId: null,
    revision: 1,
  };
}

type Answer = string[] | StorageError | Promise<string[]>;

/** A dashboard whose server answers with these diagram ids, by the place's key. */
function dashboardWith(answers: Record<string, Answer>) {
  const asked: string[] = [];
  const remembered = new Map<string, string>();
  const client: DashboardClient = {
    async listDashboard(place: AccountPlace = personalPlace) {
      asked.push(placeKey(place));
      const answer = await (answers[placeKey(place)] ??
        new StorageError("not_found", "No team has this id."));
      if (answer instanceof StorageError) {
        throw answer;
      }
      return answer.map(diagram);
    },
    async setFavorite() {},
    async remove() {},
    async leave() {},
  };
  const dashboard = new DashboardState(client, {
    getItem: (key) => remembered.get(key) ?? null,
    setItem: (key, value) => void remembered.set(key, value),
  });
  return { dashboard, asked, remembered };
}

const shownIds = (dashboard: DashboardState) => dashboard.diagrams.map(({ id }) => id);

test("DM-06.1 a place shows its own diagrams, is read once and is remembered", async () => {
  const { dashboard, asked, remembered } = dashboardWith({
    personal: ["notes"],
    "team:shop": ["orders"],
  });
  await dashboard.openPlace(personalPlace);
  expect(shownIds(dashboard)).toEqual(["notes"]);

  const opened = dashboard.openPlace(shop);
  expect(dashboard.status).toBe("loading");
  expect(shownIds(dashboard)).toEqual([]);
  await opened;
  await dashboard.openPlace(shop);
  expect(dashboard.status).toBe("ready");
  expect(shownIds(dashboard)).toEqual(["orders"]);
  expect(asked).toEqual(["personal", "team:shop"]);
  expect(remembered.get(rememberedPlaceKey)).toBe("team:shop");
});

test("DM-06.1 a team the person is not in, and Shared with me with nothing in it, show Personal", async () => {
  for (const gone of [shop, sharedPlace]) {
    const { dashboard, remembered } = dashboardWith({ personal: ["notes"], shared: [] });
    await dashboard.openPlace(gone);
    expect(dashboard.place).toEqual(personalPlace);
    expect(dashboard.status).toBe("ready");
    expect(shownIds(dashboard)).toEqual(["notes"]);
    expect(remembered.get(rememberedPlaceKey)).toBe("personal");
  }
});

test("DM-06.1 a team whose list fails stays the place, and Try again reads it", async () => {
  const answers: Record<string, Answer> = {
    personal: ["notes"],
    "team:shop": new StorageError("offline", "No connection."),
  };
  const { dashboard, remembered } = dashboardWith(answers);
  await dashboard.openPlace(shop);
  expect(dashboard.status).toBe("failed");
  expect(dashboard.place).toEqual(shop);
  expect(remembered.size).toBe(0);

  answers["team:shop"] = ["orders"];
  await dashboard.load();
  expect(shownIds(dashboard)).toEqual(["orders"]);
});

test("DM-06.1 an answer that comes after another place was opened is dropped", async () => {
  let answerShop: (diagramIds: string[]) => void = () => {};
  const { dashboard } = dashboardWith({
    "team:shop": new Promise<string[]>((resolve) => (answerShop = resolve)),
    "team:blog": ["posts"],
  });
  const openedShop = dashboard.openPlace(shop);
  await dashboard.openPlace(blog);
  answerShop(["orders"]);
  await openedShop;
  expect(dashboard.place).toEqual(blog);
  expect(shownIds(dashboard)).toEqual(["posts"]);
});

test("DM-06.1 Shared with me is asked for once, and again after a failure", async () => {
  const answers: Record<string, Answer> = { shared: new StorageError("offline", "") };
  const { dashboard, asked } = dashboardWith(answers);
  await dashboard.askForShared();
  expect(dashboard.hasShared).toBe(false);
  answers.shared = ["contacts"];
  await dashboard.askForShared();
  await dashboard.askForShared();
  expect(dashboard.hasShared).toBe(true);
  expect(asked).toEqual(["shared", "shared"]);
});
