import { expect, test } from "vitest";

import { AccountDraftKeeper, type AccountDraft } from "./account-draft.ts";

const draft: AccountDraft = {
  userId: "bea",
  askedFor: "email",
  name: "Beatrice",
  email: "beatrice@example.com",
  deleteConfirmation: "",
};

function tabStorage() {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
}

test("TM-08.9 what was typed is there once after the way to the provider", () => {
  const storage = tabStorage();
  const keeper = new AccountDraftKeeper(() => storage);
  keeper.keep(draft);
  expect(keeper.take("bea")).toEqual(draft);
  expect(keeper.take("bea")).toBeNull();
});

test("TM-08.9 another account and a later visit find nothing, and nothing stays kept", () => {
  const storage = tabStorage();
  let now = 0;
  const keeper = new AccountDraftKeeper(
    () => storage,
    () => now,
  );
  keeper.keep(draft);
  expect(keeper.take("ada")).toBeNull();
  expect(storage.kept.size).toBe(0);

  keeper.keep(draft);
  now = 10 * 60 * 1000;
  expect(keeper.take("bea")).toBeNull();
  expect(storage.kept.size).toBe(0);
});

test("TM-08.9 a tab without storage, or with something else in it, has no draft", () => {
  const failing = new AccountDraftKeeper(() => {
    throw new Error("no storage");
  });
  failing.keep(draft);
  expect(failing.take("bea")).toBeNull();

  const storage = tabStorage();
  for (const text of ["not JSON", "null", "7", '{"userId":"bea"}']) {
    storage.setItem("dbtablesketch.account-draft", text);
    expect(new AccountDraftKeeper(() => storage).take("bea"), text).toBeNull();
  }
});
