// The switch of the tools for an agent (MC-08.7): on at first and remembered in this browser. That an
// open page follows it is in tests/e2e/agent-tools-switch.spec.ts.
import { afterEach, expect, test, vi } from "vitest";

import { AgentToolsPreference, agentToolsStorageKey } from "./agent-tools-preference.svelte.ts";

function memoryStorage(initial: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initial));
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test("MC-08.7 the tools are on at first, and what the person chose is remembered", () => {
  const storage = memoryStorage();
  const preference = new AgentToolsPreference(storage);
  expect(preference.isOn).toBe(true);
  preference.setOn(false);
  expect(preference.isOn).toBe(false);
  expect(new AgentToolsPreference(storage).isOn).toBe(false);
  preference.setOn(true);
  expect(new AgentToolsPreference(storage).isOn).toBe(true);
});

test("MC-08.7 a value the app did not write reads as on", () => {
  for (const storedText of ["", "false", "null", "{}"]) {
    const storage = memoryStorage({ [agentToolsStorageKey]: storedText });
    expect(new AgentToolsPreference(storage).isOn, storedText).toBe(true);
  }
  expect(new AgentToolsPreference(null).isOn).toBe(true);
});

test("MC-08.7 a storage that throws keeps the tools on, and the switch still works", () => {
  const refuse = () => {
    throw new Error("blocked");
  };
  const preference = new AgentToolsPreference({ getItem: refuse, setItem: refuse });
  expect(preference.isOn).toBe(true);
  preference.setOn(false);
  expect(preference.isOn).toBe(false);
});

test("MC-08.7 what another tab chose counts here, until this page stops following", () => {
  const thisWindow = new EventTarget();
  vi.stubGlobal("window", thisWindow);
  const changeInOtherTab = (key: string | null) =>
    thisWindow.dispatchEvent(Object.assign(new Event("storage"), { key }));
  const storage = memoryStorage();
  const preference = new AgentToolsPreference(storage);
  const stopFollowing = preference.followOtherTabs();

  storage.setItem(agentToolsStorageKey, "off");
  changeInOtherTab("another.key");
  expect(preference.isOn).toBe(true);
  changeInOtherTab(agentToolsStorageKey);
  expect(preference.isOn).toBe(false);
  storage.entries.clear();
  changeInOtherTab(null);
  expect(preference.isOn).toBe(true);

  stopFollowing();
  storage.setItem(agentToolsStorageKey, "off");
  changeInOtherTab(agentToolsStorageKey);
  expect(preference.isOn).toBe(true);
});
