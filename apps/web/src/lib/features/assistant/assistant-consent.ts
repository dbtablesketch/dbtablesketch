// The person's agreement to where their messages go (AI-01.6), kept in this browser for their account,
// the host and whose key pays (AI-13.4). Another account, another host and another key are asked anew.
import {
  browserStorage,
  type PreferencesStorage,
} from "#lib/features/diagrams/saving-preferences.svelte.ts";
import { storageName } from "#lib/storage/storage-names.ts";

import type { AssistantProvider } from "./assistant-chat.ts";

/** The name for the instance's key is from before people had their own, so those agreements stay good. */
const consentKey = (accountId: string, { host, keyOwner }: AssistantProvider) =>
  keyOwner === "own"
    ? storageName(`dbtablesketch.assistant-own-key-consent.${accountId}.${host}`)
    : storageName(`dbtablesketch.assistant-consent.${accountId}.${host}`);

export function hasAssistantConsent(
  accountId: string,
  provider: AssistantProvider,
  storage: PreferencesStorage | null = browserStorage(),
): boolean {
  try {
    return storage?.getItem(consentKey(accountId, provider)) === "given";
  } catch {
    return false;
  }
}

export function keepAssistantConsent(
  accountId: string,
  provider: AssistantProvider,
  storage: PreferencesStorage | null = browserStorage(),
): void {
  try {
    storage?.setItem(consentKey(accountId, provider), "given");
  } catch {
    // Storage can be blocked (private windows): the next editor asks again.
  }
}
