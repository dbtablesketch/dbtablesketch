// The sample mail server of the design preview's Email section (SV-11), kept in the page: nothing is
// asked of a server, no mail is sent and nothing outlives a reload.
import type { EmailSettingsPorts } from "#lib/features/settings/email-settings-state.svelte.ts";
import type { EmailSettings } from "#lib/server-api/email-settings-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

const workingSettings: EmailSettings = {
  isEnabled: true,
  problem: null,
  host: "smtp.example.com",
  port: 587,
  security: "starttls",
  username: "diagrams",
  isPasswordSet: true,
  senderAddress: "diagrams@example.com",
  senderName: "Diagrams",
  isPublicUrlSet: true,
  fieldsSetByEnvironment: [],
};

const newInstanceSettings: EmailSettings = {
  ...workingSettings,
  isEnabled: false,
  host: "",
  username: "",
  isPasswordSet: false,
  senderAddress: "",
  senderName: "",
};

/** The settings each state starts with; those not here start with settings that work. */
const settingsByView: Record<string, EmailSettings> = {
  off: newInstanceSettings,
  "no-public-url": { ...newInstanceSettings, isPublicUrlSet: false },
  environment: {
    ...workingSettings,
    fieldsSetByEnvironment: ["isEnabled", "host", "port", "security", "username", "password"],
  },
  "password-again": { ...workingSettings, isPasswordSet: false, problem: "password_required" },
};

/** The failed test of each step, as the server answers it. */
const testFailures: Record<string, { step: string; message: string; reply: string | null }> = {
  "test-failed-connect": {
    step: "connect",
    message: "The mail server could not be reached. Check the host and the port.",
    reply: null,
  },
  "test-failed-tls": {
    step: "tls",
    message: "The mail server's certificate is for another host name.",
    reply: null,
  },
  "test-failed-sign-in": {
    step: "sign_in",
    message: "The mail server refused the username or the password.",
    reply: "535 5.7.8 Authentication credentials invalid",
  },
  "test-failed-send": {
    step: "send",
    message: "The mail server refused the mail.",
    reply: "550 5.7.1 Sender address not allowed",
  },
};

/** The requests of the section on the sample mail server. */
export function previewEmailPorts(viewName: string): EmailSettingsPorts {
  let settings = settingsByView[viewName] ?? workingSettings;
  return {
    readSettings: async () => settings,
    saveSettings: async ({ password, port, ...changes }) => {
      settings = {
        ...settings,
        ...changes,
        port: port ?? settings.port,
        isPasswordSet: settings.isPasswordSet || password !== undefined,
        problem: null,
      };
      return settings;
    },
    sendTestMail: async () => {
      const failure = testFailures[viewName];
      if (failure !== undefined) {
        throw new AuthRequestError({
          code: "email_failed",
          message: failure.message,
          status: 502,
          details: failure,
        });
      }
      return "ada@example.com";
    },
    onForbidden: () => {},
  };
}
