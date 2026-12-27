// The Email section's state on fake requests (SV-11.1 to SV-11.4).
import { expect, test, vi } from "vitest";

import { emailMessages } from "#lib/i18n/email-messages.ts";
import type { EmailSettings } from "#lib/server-api/email-settings-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { EmailSettingsState, type EmailSettingsPorts } from "./email-settings-state.svelte.ts";

const workingSettings: EmailSettings = {
  isEnabled: true,
  problem: null,
  host: "smtp.example.com",
  port: 587,
  security: "starttls",
  username: "diagrams",
  isPasswordSet: true,
  senderAddress: "diagrams@example.com",
  senderName: "",
  isPublicUrlSet: true,
  fieldsSetByEnvironment: [],
};

async function loadedState(
  settings: Partial<EmailSettings> = {},
  changedPorts: Partial<EmailSettingsPorts> = {},
) {
  const loaded = { ...workingSettings, ...settings };
  const ports = {
    readSettings: vi.fn(async () => loaded),
    saveSettings: vi.fn(async () => loaded),
    sendTestMail: vi.fn(async () => "ada@example.com"),
    onForbidden: vi.fn(),
    ...changedPorts,
  };
  const state = new EmailSettingsState(ports, "Not understood.");
  await state.load();
  return { state, ports };
}

test("SV-11.1 only changed fields are saved, and an empty port is the usual one", async () => {
  const { state, ports } = await loadedState({ username: "", isPasswordSet: false });
  expect(state.hasChanges).toBe(false);
  state.form.senderName = " Diagrams ";
  state.form.port = "";
  await state.save();
  expect(ports.saveSettings).toHaveBeenCalledWith({ senderName: "Diagrams", port: null });
  expect(state.isSavedNoticeShown).toBe(true);
});

test("SV-11.1 the usual port follows the security, and a typed one stays", async () => {
  const { state } = await loadedState();
  state.chooseSecurity("tls");
  expect(state.form.port).toBe("465");
  state.form.port = "2525";
  state.chooseSecurity("none");
  expect(state.form.port).toBe("2525");
});

test("SV-11.1 a text that is no port is refused without a request", async () => {
  const { state, ports } = await loadedState();
  for (const text of ["0", "65536", "smtp", "-1", "5.5"]) {
    state.form.port = text;
    await state.save();
    expect(state.fieldErrors.port, text).toBe(emailMessages.portInvalid);
  }
  expect(ports.saveSettings).not.toHaveBeenCalled();
});

test("SV-11.2 another mail server needs the password again before the save", async () => {
  const { state, ports } = await loadedState();
  expect(state.isPasswordNeededAgain).toBe(false);
  state.form.host = "mail.example.com";
  expect(state.isPasswordNeededAgain).toBe(true);
  await state.save();
  expect(state.fieldErrors.password).toBe(emailMessages.passwordAgain);
  expect(ports.saveSettings).not.toHaveBeenCalled();

  const password = "mail server ".repeat(2);
  state.form.password = password;
  await state.save();
  expect(ports.saveSettings).toHaveBeenCalledWith({ host: "mail.example.com", password });
  expect(state.form.password).toBe("");
});

test("SV-11.3 a password another key made unusable is asked for, but email can be turned off", async () => {
  const { state, ports } = await loadedState({
    isPasswordSet: false,
    problem: "password_required",
  });
  expect(state.isPasswordNeededAgain).toBe(true);
  expect(state.testObstacle).toBe(emailMessages.testNeedsWorkingSettings);
  state.form.isEnabled = false;
  await state.save();
  expect(ports.saveSettings).toHaveBeenCalledWith({ isEnabled: false });
});

test("SV-11.1 without a public URL email can be turned off but not on", async () => {
  const off = await loadedState({ isEnabled: false, isPublicUrlSet: false });
  expect(off.state.canBeEnabled).toBe(false);
  const on = await loadedState({ isPublicUrlSet: false, problem: "public_url_required" });
  expect(on.state.canBeEnabled).toBe(true);
});

test("SV-11.1 a refusal shows under its field, and any other above the form", async () => {
  const failures = [
    new AuthRequestError({
      code: "insecure_sign_in",
      message: "Not without security.",
      status: 422,
      fields: { security: { code: "insecure_sign_in", message: "Not without security." } },
    }),
    new Error("broken"),
  ];
  const { state } = await loadedState(
    {},
    {
      saveSettings: async () => {
        throw failures.shift();
      },
    },
  );
  state.chooseSecurity("none");
  await state.save();
  expect(state.fieldErrors).toEqual({ security: "Not without security." });
  expect(state.formProblem).toBeNull();
  await state.save();
  expect(state.fieldErrors).toEqual({});
  expect(state.formProblem).toBe("Not understood.");
});

test("SV-11.4 the test uses the saved settings, so it waits for a save", async () => {
  const { state, ports } = await loadedState();
  state.form.senderName = "Diagrams";
  expect(state.testObstacle).toBe(emailMessages.testNeedsSave);
  await state.sendTest();
  expect(ports.sendTestMail).not.toHaveBeenCalled();
  state.form.senderName = "";
  await state.sendTest();
  expect(state.testResult).toEqual({ kind: "sent", recipient: "ada@example.com" });
});

test("SV-11.4 a failed test says the step, what is wrong and the reply", async () => {
  const { state } = await loadedState(
    {},
    {
      sendTestMail: async () => {
        throw new AuthRequestError({
          code: "email_failed",
          message: "Refused.",
          status: 502,
          details: { step: "sign_in", reply: "535 No" },
        });
      },
    },
  );
  await state.sendTest();
  expect(state.testResult).toEqual({
    kind: "failed",
    lines: [emailMessages.failedSteps.sign_in, "Refused.", emailMessages.mailServerReply("535 No")],
  });
});

test("SV-11.1 somebody who is not the admin any more leaves the page", async () => {
  const { state, ports } = await loadedState(
    {},
    {
      readSettings: async () => {
        throw new AuthRequestError({ code: "forbidden", message: "No.", status: 403 });
      },
    },
  );
  expect(ports.onForbidden).toHaveBeenCalledOnce();
  expect(state.loadState).toBe("loading");
});
