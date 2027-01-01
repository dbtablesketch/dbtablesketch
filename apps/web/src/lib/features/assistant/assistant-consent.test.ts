// The agreement to where messages go, by account and host (AI-01.6).
import { expect, test } from "vitest";

import { hasAssistantConsent, keepAssistantConsent } from "./assistant-consent.ts";

const example = { host: "api.example.com", model: "example-model" };

function memoryStorage() {
  const stored = new Map<string, string>();
  return {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  };
}

test("AI-01.6 the agreement holds for that account and that host only", () => {
  const storage = memoryStorage();
  expect(hasAssistantConsent("ada", example, storage)).toBe(false);
  keepAssistantConsent("ada", example, storage);
  expect(hasAssistantConsent("ada", example, storage)).toBe(true);
  expect(hasAssistantConsent("omar", example, storage)).toBe(false);
  expect(hasAssistantConsent("ada", { ...example, host: "models.example.com" }, storage)).toBe(
    false,
  );
  expect(hasAssistantConsent("ada", { ...example, host: "api.example.com:8443" }, storage)).toBe(
    false,
  );
});

test("AI-13.4 the agreement is for one's own key or for the instance's, whose earlier ones stay good", () => {
  const storage = memoryStorage();
  storage.setItem("dbtablesketch.assistant-consent.ada.api.example.com", "given");
  expect(hasAssistantConsent("ada", { ...example, keyOwner: "instance" }, storage)).toBe(true);
  expect(hasAssistantConsent("ada", { ...example, keyOwner: "own" }, storage)).toBe(false);
  keepAssistantConsent("ada", { ...example, keyOwner: "own", host: "models.example.com" }, storage);
  expect(hasAssistantConsent("ada", { ...example, host: "models.example.com" }, storage)).toBe(
    false,
  );
});

test("AI-01.6 where the browser keeps nothing it is asked again", () => {
  const blockedStorage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  for (const storage of [null, blockedStorage]) {
    keepAssistantConsent("ada", example, storage);
    expect(hasAssistantConsent("ada", example, storage)).toBe(false);
  }
});
