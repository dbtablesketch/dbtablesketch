import { expect, test } from "vitest";

import { usageChoiceName } from "@dbtablesketch/usage-analytics";

import { AppUsageChoice, type UsageChoiceWindow } from "./usage-choice.svelte.ts";

function windowForTests({ isStorageFull = false, navigator = {} } = {}) {
  const values = new Map<string, string>();
  const listeners = new Map<string, () => void>();
  const choiceWindow = {
    localStorage: {
      getItem: (name: string) => values.get(name) ?? null,
      setItem: (name: string, value: string) => {
        if (isStorageFull) {
          throw new Error("full");
        }
        values.set(name, value);
      },
      removeItem: (name: string) => void values.delete(name),
    },
    navigator,
    self: null,
    top: null,
    addEventListener: (name: string, listener: () => void) => void listeners.set(name, listener),
    removeEventListener: (name: string) => void listeners.delete(name),
  } as unknown as UsageChoiceWindow;
  return { choiceWindow, values, listeners };
}

test("WS-11.2 the app keeps the answer where the website reads it", () => {
  const { choiceWindow, values } = windowForTests();
  const usageChoice = new AppUsageChoice(choiceWindow);
  expect(usageChoice.current).toBeNull();
  usageChoice.give("accepted");
  expect(usageChoice.current).toBe("accepted");
  expect(values.get(usageChoiceName)).toBe("accepted");
});

test("WS-11.3 an answer given in another tab holds at once, until the page stops following", () => {
  const { choiceWindow, values, listeners } = windowForTests();
  const usageChoice = new AppUsageChoice(choiceWindow);
  const stopFollowing = usageChoice.follow();
  usageChoice.give("accepted");
  values.set(usageChoiceName, "declined");
  listeners.get("storage")?.();
  expect(usageChoice.current).toBe("declined");
  stopFollowing();
  expect(listeners.size).toBe(0);
});

test("WS-11.2 an answer the browser does not keep is No thanks", () => {
  const usageChoice = new AppUsageChoice(windowForTests({ isStorageFull: true }).choiceWindow);
  usageChoice.give("accepted");
  expect(usageChoice.current).toBe("declined");
  expect(usageChoice.isAnswerLost).toBe(true);
});

test("WS-11.2 Global Privacy Control is No thanks", () => {
  const { choiceWindow } = windowForTests({ navigator: { globalPrivacyControl: true } });
  const usageChoice = new AppUsageChoice(choiceWindow);
  expect(usageChoice.hasGlobalPrivacyControl).toBe(true);
  expect(usageChoice.current).toBe("declined");
});
