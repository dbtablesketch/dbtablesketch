import { expect, test } from "vitest";

import { keepChoice, readChoice, shouldAsk, usageChoiceName, visitorOf } from "./choice";
import { memoryStorage, visitorForTests } from "./page-for-tests";

function throwBlocked(): never {
  throw new Error("blocked");
}

test("WS-11.2 a visitor is asked until there is an answer", () => {
  const visitor = visitorForTests();
  expect(readChoice(visitor)).toBeNull();
  expect(shouldAsk(visitor)).toBe(true);
  expect(keepChoice(visitor, "declined")).toBe(true);
  expect(readChoice(visitor)).toBe("declined");
  expect(shouldAsk(visitor)).toBe(false);
});

test("WS-11.2 a kept value that is no answer is asked again and counts nothing", () => {
  const storage = memoryStorage();
  storage.values.set(usageChoiceName, "yes");
  expect(readChoice(visitorForTests({ storage }))).toBeNull();
});

test("WS-11.2 an embed and Global Privacy Control are No thanks, even after an Accept", () => {
  for (const change of [{ isEmbedded: true }, { hasGlobalPrivacyControl: true }]) {
    const visitor = visitorForTests(change);
    expect(shouldAsk(visitor)).toBe(false);
    keepChoice(visitor, "accepted");
    expect(readChoice(visitor)).toBe("declined");
  }
});

test("WS-11.2 blocked storage is No thanks for this visit", () => {
  const blockedStorage = {
    getItem: throwBlocked,
    setItem: throwBlocked,
    removeItem: throwBlocked,
  };
  for (const storage of [null, blockedStorage]) {
    const visitor = visitorForTests({ storage });
    expect(keepChoice(visitor, "accepted")).toBe(false);
    expect(readChoice(visitor)).toBe("declined");
    expect(shouldAsk(visitor)).toBe(false);
  }
});

test("WS-11.3 the choice can be changed both ways", () => {
  const visitor = visitorForTests();
  for (const choice of ["accepted", "declined", "accepted"] as const) {
    keepChoice(visitor, choice);
    expect(readChoice(visitor)).toBe(choice);
  }
});

test("WS-11.3 an Accept does not outlive a No thanks that could not be kept", () => {
  const storage = memoryStorage();
  storage.values.set(usageChoiceName, "accepted");
  const visitor = visitorForTests({ storage: { ...storage, setItem: throwBlocked } });
  expect(keepChoice(visitor, "declined")).toBe(false);
  expect(readChoice(visitor)).toBeNull();
});

test("WS-11.2 the visitor is read from the window", () => {
  const localStorage = memoryStorage();
  const topWindow = {};
  const page = { localStorage, navigator: {}, self: topWindow, top: topWindow };
  expect(visitorOf(page)).toEqual(visitorForTests({ storage: localStorage }));
  expect(visitorOf(page, "next-name").storageName).toBe("next-name");
  expect(visitorOf({ ...page, top: {} }).isEmbedded).toBe(true);
  expect(
    visitorOf({ ...page, navigator: { globalPrivacyControl: true } }).hasGlobalPrivacyControl,
  ).toBe(true);
  const blockedPage = {
    navigator: {},
    self: topWindow,
    top: topWindow,
    get localStorage() {
      return throwBlocked();
    },
  };
  expect(visitorOf(blockedPage).storage).toBeNull();
});
