// Whether this browser's pages offer tools to an agent (MC-08.7): on at first, turned off in
// Preferences and remembered in this browser. The page has one of it, so the dialog and what offers
// the tools read the same answer.
import {
  browserStorage,
  type PreferencesStorage,
} from "#lib/features/diagrams/saving-preferences.svelte.ts";
import { storageName } from "#lib/storage/storage-names.ts";

export const agentToolsStorageKey = storageName("dbtablesketch.agent-tools");

/** Only "off" turns the tools off: a missing, broken or unreadable value reads as on. */
function readIsOn(storage: PreferencesStorage | null): boolean {
  try {
    return storage?.getItem(agentToolsStorageKey) !== "off";
  } catch {
    return true;
  }
}

export class AgentToolsPreference {
  isOn = $state(true);

  readonly #storage: PreferencesStorage | null;

  constructor(storage: PreferencesStorage | null = browserStorage()) {
    this.#storage = storage;
    this.isOn = readIsOn(storage);
  }

  setOn(isOn: boolean): void {
    this.isOn = isOn;
    try {
      this.#storage?.setItem(agentToolsStorageKey, isOn ? "on" : "off");
    } catch {
      // Storage can be blocked (private windows); the choice then lasts for this visit only.
    }
  }

  /** Takes over what another tab of this browser chose, until the returned function is called. */
  followOtherTabs(): () => void {
    const readAgain = (event: StorageEvent) => {
      // No key: the whole storage was cleared.
      if (event.key === agentToolsStorageKey || event.key === null) {
        this.isOn = readIsOn(this.#storage);
      }
    };
    window.addEventListener("storage", readAgain);
    return () => window.removeEventListener("storage", readAgain);
  }
}

export const agentToolsPreference = new AgentToolsPreference();
