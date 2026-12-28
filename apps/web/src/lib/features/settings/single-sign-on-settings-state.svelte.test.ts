// The Single sign-on section's state on fake requests (TM-08.1, TM-08.8).
import { expect, test, vi } from "vitest";

import { singleSignOnMessages } from "#lib/i18n/single-sign-on-messages.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { SingleSignOnSettings } from "#lib/server-api/single-sign-on-client.ts";

import {
  SingleSignOnSettingsState,
  type SingleSignOnSettingsPorts,
} from "./single-sign-on-settings-state.svelte.ts";

const workingSettings: SingleSignOnSettings = {
  problem: null,
  issuer: "https://login.example.com",
  clientId: "diagrams",
  isClientSecretSet: true,
  buttonName: "Example",
  createsAccounts: false,
  requiredClaim: "",
  requiredClaimValue: "",
  groupsClaim: "groups",
  sessionHours: 24,
  isPasswordSignInOn: true,
  peopleNotConnected: 3,
  redirectAddress: "https://diagrams.example.com/api/auth/oidc/callback",
  fieldsSetByEnvironment: [],
};

const withoutProvider: Partial<SingleSignOnSettings> = {
  issuer: "",
  clientId: "",
  isClientSecretSet: false,
  groupsClaim: "",
  peopleNotConnected: null,
};

/** A secret somebody types, built at run time. */
const typedSecret = "paper lantern ".repeat(2);

async function loadedState(
  settings: Partial<SingleSignOnSettings> = {},
  changedPorts: Partial<SingleSignOnSettingsPorts> = {},
) {
  const loaded = { ...workingSettings, ...settings };
  const ports = {
    readSettings: vi.fn(async () => loaded),
    saveSettings: vi.fn(async () => loaded),
    onForbidden: vi.fn(),
    ...changedPorts,
  };
  const state = new SingleSignOnSettingsState(ports, "Not understood.");
  await state.load();
  return { state, ports };
}

test("TM-08.1 only changed fields are saved, and the client secret is gone from the form", async () => {
  const { state, ports } = await loadedState(withoutProvider);
  expect(state.hasChanges).toBe(false);
  state.form.issuer = " https://login.example.com ";
  state.form.clientId = "diagrams";
  state.form.clientSecret = typedSecret;
  await state.save();
  expect(ports.saveSettings).toHaveBeenCalledWith({
    issuer: "https://login.example.com",
    clientId: "diagrams",
    clientSecret: typedSecret,
  });
  expect(state.form.clientSecret).toBe("");
  expect(state.isSavedNoticeShown).toBe(true);
});

test("TM-08.1 another issuer or client needs the client secret again before the save", async () => {
  const { state, ports } = await loadedState();
  for (const field of ["issuer", "clientId"] as const) {
    const savedText = state.form[field];
    state.form[field] = `${savedText}-2`;
    expect(state.isClientSecretNeededAgain, field).toBe(true);
    await state.save();
    expect(state.fieldErrors.clientSecret, field).toBe(singleSignOnMessages.clientSecretAgain);
    state.form[field] = savedText;
    expect(state.isClientSecretNeededAgain, field).toBe(false);
  }
  expect(ports.saveSettings).not.toHaveBeenCalled();
  // Taking the provider away needs none.
  state.form.issuer = "";
  await state.save();
  expect(ports.saveSettings).toHaveBeenCalledWith({ issuer: "" });
});

test("TM-08.1 a refusal stands under its field, and one about no field above the form", async () => {
  const refusal = { code: "issuer_unreachable", message: "Nothing there." };
  const { state } = await loadedState(
    {},
    {
      saveSettings: vi
        .fn()
        .mockRejectedValueOnce(
          new AuthRequestError({ ...refusal, status: 422, fields: { issuer: refusal } }),
        )
        .mockRejectedValueOnce(
          new AuthRequestError({
            code: "public_url_required",
            message: "No public URL.",
            status: 422,
          }),
        ),
    },
  );
  state.form.issuer = "https://other.example.com";
  state.form.clientSecret = typedSecret;
  await state.save();
  expect(state.fieldErrors).toEqual({ issuer: "Nothing there." });
  expect(state.formProblem).toBeNull();
  await state.save();
  expect(state.fieldErrors).toEqual({});
  expect(state.formProblem).toBe("No public URL.");
});

test("TM-08.1 hours outside 1 to 720 are refused without a request", async () => {
  const { state, ports } = await loadedState();
  for (const text of ["", "0", "721", "1.5", "a day"]) {
    state.form.sessionHours = text;
    await state.save();
    expect(state.fieldErrors.sessionHours, text).toBe(singleSignOnMessages.sessionHoursInvalid);
  }
  expect(ports.saveSettings).not.toHaveBeenCalled();
});

test("TM-08.1 somebody who is no admin any more leaves the page", async () => {
  const forbidden = new AuthRequestError({ code: "forbidden", message: "No.", status: 403 });
  const { ports } = await loadedState(
    {},
    {
      readSettings: async () => {
        throw forbidden;
      },
    },
  );
  expect(ports.onForbidden).toHaveBeenCalledOnce();
});

test("TM-08.8 turning passwords off asks first, and saves only after a yes", async () => {
  const { state, ports } = await loadedState();
  state.form.isPasswordSignInOn = false;
  await state.save();
  expect(state.isAskingAboutPasswords).toBe(true);
  expect(ports.saveSettings).not.toHaveBeenCalled();
  state.closeQuestion();
  expect(state.isAskingAboutPasswords).toBe(false);
  expect(state.hasChanges).toBe(true);
  await state.confirmPasswordsOff();
  expect(ports.saveSettings).not.toHaveBeenCalled();

  await state.save();
  await state.confirmPasswordsOff();
  expect(ports.saveSettings).toHaveBeenCalledExactlyOnceWith({ isPasswordSignInOn: false });
  expect(state.isAskingAboutPasswords).toBe(false);
});

test("TM-08.8 turning passwords on again asks nothing", async () => {
  const { state, ports } = await loadedState({ isPasswordSignInOn: false });
  state.form.isPasswordSignInOn = true;
  await state.save();
  expect(ports.saveSettings).toHaveBeenCalledWith({ isPasswordSignInOn: true });
});

test("TM-08.8 passwords are turned off only for the provider that is saved", async () => {
  const unset = await loadedState(withoutProvider);
  expect(unset.state.passwordsOffObstacle).toBe(singleSignOnMessages.passwordSignInNeedsProvider);

  const { state, ports } = await loadedState();
  expect(state.passwordsOffObstacle).toBeNull();
  state.form.isPasswordSignInOn = false;
  state.form.issuer = "https://other.example.com";
  state.form.clientSecret = typedSecret;
  await state.save();
  expect(state.isAskingAboutPasswords).toBe(false);
  expect(state.fieldErrors.isPasswordSignInOn).toBe(
    singleSignOnMessages.passwordSignInNeedsSavedProvider,
  );
  expect(ports.saveSettings).not.toHaveBeenCalled();
});

test("TM-10.1 the section says that members stay when the claim or the provider goes", async () => {
  const { state } = await loadedState();
  expect(state.warnings).toEqual([]);
  state.form.groupsClaim = "";
  expect(state.warnings).toEqual([singleSignOnMessages.membersStay]);
  state.form.groupsClaim = "roles";
  expect(state.warnings).toEqual([]);
  state.form.issuer = "";
  expect(state.warnings).toEqual([singleSignOnMessages.membersStay]);

  const withoutClaim = await loadedState({ groupsClaim: "" });
  withoutClaim.state.form.issuer = "";
  expect(withoutClaim.state.warnings).toEqual([]);
});

test("TM-08.8 with passwords off, another issuer warns that nobody is connected to it", async () => {
  const { state } = await loadedState({ isPasswordSignInOn: false });
  state.form.issuer = "https://other.example.com";
  expect(state.warnings).toEqual([singleSignOnMessages.nobodyConnected]);
  state.form.isPasswordSignInOn = true;
  expect(state.warnings).toEqual([]);
});
