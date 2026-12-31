// What the admin decides about people's own AI keys, on fake requests (AI-13.5).
import { expect, test, vi } from "vitest";

import { assistantSettingsMessages } from "#lib/i18n/assistant-settings-messages.ts";

import {
  OwnKeyRulesState,
  type OwnKeyRules,
  type OwnKeyRulesChanges,
} from "./own-key-rules-state.svelte.ts";

const labels = assistantSettingsMessages.ownKeys;

const company = {
  id: "company",
  name: "Company models",
  kind: "openai_compatible" as const,
  address: "https://models.example.com/v1",
};

const firstRules: OwnKeyRules = {
  areAllowed: true,
  addresses: [{ ...company, peopleCount: 2 }],
  isAllowedSetByEnvironment: false,
  areAddressesSetByEnvironment: false,
};

async function loadedState() {
  const saveRules = vi.fn(async ({ areAllowed = true, addresses }: OwnKeyRulesChanges) => ({
    ...firstRules,
    areAllowed,
    addresses: (addresses ?? firstRules.addresses).map((address, position) => ({
      ...address,
      id: address.id ?? `new-${position}`,
      peopleCount: 0,
    })),
  }));
  const state = new OwnKeyRulesState(
    { readRules: async () => firstRules, saveRules },
    "Not understood.",
  );
  await state.load();
  return { state, saveRules };
}

test("AI-13.5 the switch is saved at once, and goes back when that fails", async () => {
  const { state, saveRules } = await loadedState();
  state.areAllowed = false;
  await state.saveAllowed();
  expect(saveRules).toHaveBeenCalledWith({ areAllowed: false });
  expect(state.notice).toBe(labels.turnedOff);

  saveRules.mockRejectedValueOnce(new Error("lost"));
  state.areAllowed = true;
  await state.saveAllowed();
  expect(state.areAllowed).toBe(false);
  expect(state.problem).toBe("Not understood.");
});

test("AI-13.5 an address needs a name and http or https, and joins the others", async () => {
  const { state, saveRules } = await loadedState();
  state.newAddress.address = "models.example.net/v1";
  await state.addAddress();
  expect(state.fieldErrors).toEqual({ name: labels.nameRequired, address: labels.addressInvalid });
  expect(saveRules).not.toHaveBeenCalled();

  state.newAddress.name = " Local ";
  state.newAddress.address = " http://localhost:11434/v1 ";
  expect(state.isUnencrypted).toBe(true);
  await state.addAddress();
  expect(saveRules).toHaveBeenCalledWith({
    addresses: [
      company,
      { name: "Local", kind: "openai_compatible", address: "http://localhost:11434/v1" },
    ],
  });
  expect(state.notice).toBe(labels.added("Local"));
  expect(state.newAddress).toEqual({ name: "", kind: "openai_compatible", address: "" });
});

test("AI-13.5 a removed address is left out, and one that could not be removed says why", async () => {
  const { state, saveRules } = await loadedState();
  const [address] = state.rules!.addresses;
  saveRules.mockRejectedValueOnce(new Error("lost"));
  expect(await state.removeAddress(address!)).toBe("Not understood.");
  expect(state.rules?.addresses).toHaveLength(1);
  expect(await state.removeAddress(address!)).toBeNull();
  expect(saveRules).toHaveBeenLastCalledWith({ addresses: [] });
  expect(state.rules?.addresses).toEqual([]);
});
