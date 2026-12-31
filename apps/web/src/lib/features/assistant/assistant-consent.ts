// The person's agreement to where their messages go (AI-01.6), kept in this browser for their account
// and the host. Another account, and another host, are asked anew.
import {
  browserStorage,
  type PreferencesStorage,
} from "#lib/features/diagrams/saving-preferences.svelte.ts";
import { storageName } from "#lib/storage/storage-names.ts";

const consentKey = (accountId: string, host: string) =>
  storageName(`dbtablesketch.assistant-consent.${accountId}.${host}`);

export function hasAssistantConsent(
  accountId: string,
  host: string,
  storage: PreferencesStorage | null = browserStorage(),
): boolean {
  try {
    return storage?.getItem(consentKey(accountId, host)) === "given";
  } catch {
    return false;
  }
}

export function keepAssistantConsent(
  accountId: string,
  host: string,
  storage: PreferencesStorage | null = browserStorage(),
): void {
  try {
    storage?.setItem(consentKey(accountId, host), "given");
  } catch {
    // Storage can be blocked (private windows): the next editor asks again.
  }
}
