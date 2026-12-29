// The switches of the notifications section on fake requests (AC-06.5).
import { expect, test, vi } from "vitest";

import type { NotificationKind } from "#lib/server-api/notifications-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { NotificationSettingsState } from "./notification-settings-state.svelte.ts";

const everyKindOn = {
  diagram_shared: true,
  invitation_accepted: true,
  discussion_mention: true,
  discussion_reply: true,
};

async function loadedState() {
  const ports = {
    readSwitches: vi.fn(async () => ({ ...everyKindOn })),
    changeSwitch: vi.fn<(kind: NotificationKind, isOn: boolean) => Promise<void>>(
      async () => undefined,
    ),
    onSignedOut: vi.fn(),
  };
  const state = new NotificationSettingsState(ports);
  await state.load();
  return { state, ports };
}

const lostConnection = new AuthRequestError({
  code: "unreachable",
  message: "No connection.",
  status: 0,
});

test("AC-06.5 a change shows at once and is saved", async () => {
  const { state, ports } = await loadedState();
  const change = state.change("diagram_shared", false);
  expect(state.switches).toEqual({ ...everyKindOn, diagram_shared: false });
  expect(state.isSavedNoticeShown).toBe(false);
  await change;
  expect(ports.changeSwitch).toHaveBeenCalledExactlyOnceWith("diagram_shared", false);
  expect(state.isSavedNoticeShown).toBe(true);
});

test("AC-06.5 quick changes are sent one after another", async () => {
  const { state, ports } = await loadedState();
  let finishFirst = () => {};
  ports.changeSwitch.mockImplementationOnce(
    () => new Promise((resolve) => (finishFirst = () => resolve(undefined))),
  );
  void state.change("diagram_shared", false);
  const lastChange = state.change("diagram_shared", true);
  await vi.waitFor(() => expect(ports.changeSwitch).toHaveBeenCalledOnce());
  finishFirst();
  await lastChange;
  expect(ports.changeSwitch.mock.calls).toEqual([
    ["diagram_shared", false],
    ["diagram_shared", true],
  ]);
  expect(state.switches?.diagram_shared).toBe(true);
});

test("AC-06.5 a change that is not saved is taken back", async () => {
  const { state, ports } = await loadedState();
  ports.changeSwitch.mockRejectedValueOnce(lostConnection);
  await state.change("invitation_accepted", false);
  expect(state.switches?.invitation_accepted).toBe(true);
  expect(state.problem).toBe("No connection.");
  expect(state.isSavedNoticeShown).toBe(false);
});

test("AC-06.5 switches that could not be read can be read again", async () => {
  const { state, ports } = await loadedState();
  const failedState = new NotificationSettingsState(ports);
  ports.readSwitches.mockRejectedValueOnce(lostConnection);
  await failedState.load();
  expect(failedState.switches).toBeNull();
  expect(failedState.problem).toBe("No connection.");
  await failedState.load();
  expect(failedState.switches).toEqual(state.switches);
  expect(failedState.problem).toBeNull();
});
