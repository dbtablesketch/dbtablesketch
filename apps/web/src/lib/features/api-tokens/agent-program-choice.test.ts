import { expect, test } from "vitest";

import {
  agentProgramStorageKey,
  readAgentProgram,
  rememberAgentProgram,
} from "./agent-program-choice.ts";

function storageWith(stored: Record<string, string>) {
  const entries = new Map(Object.entries(stored));
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
  };
}

test("MC-05.3 the chosen program is remembered, and an unknown one opens the first tab", () => {
  const storage = storageWith({});
  expect(readAgentProgram(storage)).toBe("claude-code");
  rememberAgentProgram("codex", storage);
  expect(readAgentProgram(storage)).toBe("codex");
  expect(readAgentProgram(storageWith({ [agentProgramStorageKey]: "gone" }))).toBe("claude-code");
});

test("MC-05.3 blocked storage opens the first tab and does not fail", () => {
  const refuse = () => {
    throw new Error("blocked");
  };
  const blocked = { getItem: refuse, setItem: refuse };
  expect(readAgentProgram(blocked)).toBe("claude-code");
  expect(() => rememberAgentProgram("codex", blocked)).not.toThrow();
  expect(readAgentProgram(null)).toBe("claude-code");
});
