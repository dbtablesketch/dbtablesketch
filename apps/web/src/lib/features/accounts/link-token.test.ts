// A link's token in one tab (TM-01.3, AC-06.1).
import { expect, test } from "vitest";

import { LinkTokenKeeper, linkTokenKeys } from "./link-token.ts";

function fakeStorage() {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
}

test("TM-01.3 the link's token is kept until it is forgotten", () => {
  const storage = fakeStorage();
  const keeper = new LinkTokenKeeper("invitation", () => storage);
  expect(keeper.tokenFor("")).toBeNull();
  expect(keeper.tokenFor("first")).toBe("first");
  // Back from signing in, or after a reload: the address has no token.
  expect(keeper.tokenFor("")).toBe("first");
  // A newer link goes before the kept one.
  expect(keeper.tokenFor("second")).toBe("second");
  expect([...storage.entries]).toEqual([[linkTokenKeys.invitation, "second"]]);
  keeper.forget();
  expect(keeper.tokenFor("")).toBeNull();
  expect(storage.entries.size).toBe(0);
});

test("AC-06.1 the token of a confirmation is kept apart from that of an invitation", () => {
  const storage = fakeStorage();
  const invitationKeeper = new LinkTokenKeeper("invitation", () => storage);
  const confirmationKeeper = new LinkTokenKeeper("emailConfirmation", () => storage);
  invitationKeeper.tokenFor("invitation-token");
  expect(confirmationKeeper.tokenFor("")).toBeNull();
  confirmationKeeper.tokenFor("confirmation-token");
  confirmationKeeper.forget();
  expect(invitationKeeper.tokenFor("")).toBe("invitation-token");
});

test("TM-01.3 the link opens in a browser that refuses session storage", () => {
  const keeper = new LinkTokenKeeper("invitation", () => {
    throw new Error("refused");
  });
  expect(keeper.tokenFor("first")).toBe("first");
  expect(keeper.tokenFor("")).toBeNull();
  expect(() => keeper.forget()).not.toThrow();
});
