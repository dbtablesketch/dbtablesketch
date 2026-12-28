// The sample provider of the design preview's Single sign-on section (TM-08.1), kept in the page:
// nothing is asked of a server or a provider, and nothing outlives a reload.
import type { SingleSignOnSettingsPorts } from "#lib/features/settings/single-sign-on-settings-state.svelte.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { SingleSignOnSettings } from "#lib/server-api/single-sign-on-client.ts";

const workingSettings: SingleSignOnSettings = {
  problem: null,
  issuer: "https://login.example.com/realms/staff",
  clientId: "diagrams",
  isClientSecretSet: true,
  buttonName: "Example",
  createsAccounts: true,
  requiredClaim: "",
  requiredClaimValue: "",
  groupsClaim: "groups",
  sessionHours: 24,
  isPasswordSignInOn: true,
  peopleNotConnected: 3,
  redirectAddress: "https://diagrams.example.com/api/auth/oidc/callback",
  fieldsSetByEnvironment: [],
};

const newInstanceSettings: SingleSignOnSettings = {
  ...workingSettings,
  issuer: "",
  clientId: "",
  isClientSecretSet: false,
  buttonName: "",
  createsAccounts: false,
  groupsClaim: "",
  peopleNotConnected: null,
};

/** The settings each state starts with; those not here start with settings that work. */
const settingsByView: Record<string, SingleSignOnSettings> = {
  off: newInstanceSettings,
  "no-public-url": { ...newInstanceSettings, redirectAddress: null },
  environment: {
    ...workingSettings,
    fieldsSetByEnvironment: ["issuer", "clientId", "clientSecret", "buttonName", "groupsClaim"],
  },
  "secret-again": {
    ...workingSettings,
    isClientSecretSet: false,
    problem: "client_secret_required",
  },
  "passwords-off": { ...workingSettings, isPasswordSignInOn: false },
};

/** What each state types and saves once it is open. */
export const previewSingleSignOnEdits: Record<
  string,
  Partial<Record<"issuer" | "clientSecret", string>>
> = {
  unreachable: {
    issuer: "https://login.example.com/realms/stuff",
    clientSecret: "sample ".repeat(3),
  },
};

/** The requests of the section on the sample provider. */
export function previewSingleSignOnPorts(viewName: string): SingleSignOnSettingsPorts {
  let settings = settingsByView[viewName] ?? workingSettings;
  return {
    readSettings: async () => settings,
    saveSettings: async ({ clientSecret, ...changes }) => {
      if (viewName === "unreachable" && changes.issuer) {
        const refusal = {
          code: "issuer_unreachable",
          message:
            "The server found no provider it can use at this address. Check the address and try again.",
        };
        throw new AuthRequestError({ ...refusal, status: 422, fields: { issuer: refusal } });
      }
      settings = {
        ...settings,
        ...changes,
        isClientSecretSet: settings.isClientSecretSet || clientSecret !== undefined,
        problem: null,
      };
      if (settings.issuer === "") {
        settings = { ...settings, isClientSecretSet: false, peopleNotConnected: null };
      } else {
        settings = { ...settings, peopleNotConnected: settings.peopleNotConnected ?? 5 };
      }
      return settings;
    },
    onForbidden: () => {},
  };
}
