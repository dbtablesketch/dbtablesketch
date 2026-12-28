// The state of Members from the provider on fake requests (TM-10.1, TM-10.6).
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { ClaimValue } from "#lib/server-api/single-sign-on-client.ts";

import {
  ProviderMembersState,
  type ProviderMembersPorts,
} from "./provider-members-state.svelte.ts";

const designers: ClaimValue = { value: "designers", role: "member" };

function refusal(status: number, code: string, fields = {}): AuthRequestError {
  return new AuthRequestError({ code, message: `Refused: ${code}`, status, fields });
}

async function loadedState(changedPorts: Partial<ProviderMembersPorts> = {}) {
  let claimValues = [designers];
  const ports = {
    readProviderName: vi.fn(async (): Promise<string | null> => "Example"),
    listClaimValues: vi.fn(async () => claimValues),
    addClaimValue: vi.fn(async (added: ClaimValue) => {
      claimValues = [...claimValues, added];
    }),
    removeClaimValue: vi.fn(async (removed: string) => {
      claimValues = claimValues.filter(({ value }) => value !== removed);
    }),
    onForbidden: vi.fn(),
    onSignedOut: vi.fn(),
    ...changedPorts,
  };
  const state = new ProviderMembersState(ports, {
    unexpectedAnswer: "Not understood.",
    added: (value, roleName) => `${value} added as ${roleName}`,
    removed: (value) => `${value} removed`,
    roleNames: { member: "Member", admin: "Admin" },
  });
  await state.load();
  return { state, ports };
}

test("TM-10.1 without a provider nothing is asked for and nothing shows", async () => {
  const { state, ports } = await loadedState({ readProviderName: async () => null });
  expect(state.view).toEqual({ kind: "hidden" });
  expect(ports.listClaimValues).not.toHaveBeenCalled();
});

test("TM-10.1 without a claim named the section is not there", async () => {
  const { state } = await loadedState({
    listClaimValues: async () => {
      throw refusal(404, "not_found");
    },
  });
  expect(state.view).toEqual({ kind: "hidden" });
});

test("TM-10.1 a value is added with its role, without the space around it", async () => {
  const { state, ports } = await loadedState();
  expect(state.providerName).toBe("Example");
  expect(await state.add({ value: " /staff/leads ", role: "admin" })).toBe(true);
  expect(ports.addClaimValue).toHaveBeenCalledWith({ value: "/staff/leads", role: "admin" });
  expect(state.view).toEqual({
    kind: "ready",
    claimValues: [designers, { value: "/staff/leads", role: "admin" }],
  });
  expect(state.notice).toBe("/staff/leads added as Admin");
});

test("TM-10.1 a refused value says why at its field", async () => {
  const fields = { value: { code: "claim_value_invalid", message: "Too long." } };
  const { state } = await loadedState({
    addClaimValue: async () => {
      throw refusal(422, "invalid_fields", fields);
    },
  });
  expect(await state.add(designers)).toBe(false);
  expect(state.valueError).toBe("Too long.");
  expect(state.problem).toBeNull();
});

test("TM-10.6 removing asks first, and nothing goes without a yes", async () => {
  const { state, ports } = await loadedState();
  await state.remove();
  state.askToRemove("designers");
  state.closeQuestion();
  await state.remove();
  expect(ports.removeClaimValue).not.toHaveBeenCalled();

  state.askToRemove("designers");
  await state.remove();
  expect(ports.removeClaimValue).toHaveBeenCalledExactlyOnceWith("designers");
  expect(state.view).toEqual({ kind: "ready", claimValues: [] });
  expect(state.isAskingToRemove).toBe(false);
  expect(state.notice).toBe("designers removed");
});

test("TM-10.6 a value somebody else removed closes the question and says so", async () => {
  const { state } = await loadedState({
    removeClaimValue: async () => {
      throw refusal(404, "not_found");
    },
  });
  state.askToRemove("designers");
  await state.remove();
  expect(state.isAskingToRemove).toBe(false);
  expect(state.problem).toBe("Refused: not_found");
  expect(state.view.kind).toBe("ready");
});

test("TM-10.1 somebody whose role was lowered sees the section go", async () => {
  const { state, ports } = await loadedState({
    addClaimValue: async () => {
      throw refusal(403, "forbidden");
    },
  });
  await state.add(designers);
  expect(state.view).toEqual({ kind: "hidden" });
  expect(ports.onForbidden).toHaveBeenCalledOnce();
});
