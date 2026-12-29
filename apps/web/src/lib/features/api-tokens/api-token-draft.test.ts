import { expect, test } from "vitest";

import { ApiTokenDraftKeeper, type ApiTokenDraft } from "./api-token-draft.ts";

const draft: ApiTokenDraft = {
  userId: "bea",
  name: "Backup",
  teamId: null,
  scope: "read",
  lifetimeInDays: 90,
};

function tabStorage() {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
}

test("TM-08.9 what was chosen for a token is there once, for its own account", () => {
  const storage = tabStorage();
  const keeper = new ApiTokenDraftKeeper(() => storage);
  for (const teamId of [null, "shop"]) {
    keeper.keep({ ...draft, teamId });
    expect(keeper.take("bea")).toEqual({ ...draft, teamId });
    expect(keeper.take("bea")).toBeNull();
  }
  keeper.keep(draft);
  expect(keeper.take("ada")).toBeNull();
});

test("TM-08.9 a draft with something else in it is none", () => {
  const storage = tabStorage();
  const keeper = new ApiTokenDraftKeeper(() => storage);
  for (const change of [
    { scope: "everything" },
    { lifetimeInDays: 5 },
    { teamId: 7 },
    { name: 1 },
  ]) {
    keeper.keep({ ...draft, ...change } as ApiTokenDraft);
    expect(keeper.take("bea"), JSON.stringify(change)).toBeNull();
  }
});
