// The agreement to where messages go, by account and host (AI-01.6).
import { expect, test } from "vitest";

import { hasAssistantConsent, keepAssistantConsent } from "./assistant-consent.ts";

function memoryStorage() {
  const stored = new Map<string, string>();
  return {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  };
}

test("AI-01.6 the agreement holds for that account and that host only", () => {
  const storage = memoryStorage();
  expect(hasAssistantConsent("ada", "api.example.com", storage)).toBe(false);
  keepAssistantConsent("ada", "api.example.com", storage);
  expect(hasAssistantConsent("ada", "api.example.com", storage)).toBe(true);
  expect(hasAssistantConsent("omar", "api.example.com", storage)).toBe(false);
  expect(hasAssistantConsent("ada", "models.example.com", storage)).toBe(false);
  expect(hasAssistantConsent("ada", "api.example.com:8443", storage)).toBe(false);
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
    keepAssistantConsent("ada", "api.example.com", storage);
    expect(hasAssistantConsent("ada", "api.example.com", storage)).toBe(false);
  }
});
