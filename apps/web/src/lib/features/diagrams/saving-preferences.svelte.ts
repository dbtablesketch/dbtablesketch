// Where new diagrams are saved, autosave and the place Save as used last (PG-11.2, PG-11.4, PG-17.2,
// D6 of the saving plan), remembered in this browser; the Preferences dialog changes them. Nothing
// asks about them. An `isFirstVisitQuestionOn` that an earlier version stored is ignored.

import { storageName } from "#lib/storage/storage-names.ts";

import type { SavePlace } from "./save-places.ts";

/** "later" is Decide each time: the work stays a recovery draft until the first Save asks where. */
export type NewDiagramPlace = "device" | "browser" | "later";

export const savingPreferencesStorageKey = storageName("dbtablesketch.saving-preferences");

type StoredPreferences = {
  newDiagramPlace: NewDiagramPlace | null;
  isAutosaveOn: boolean;
  /** The place Save as used last, selected the next time it opens (PG-11.2). */
  lastSavePlace: SavePlace | null;
};

export type PreferencesStorage = Pick<Storage, "getItem" | "setItem">;

const defaults: StoredPreferences = {
  newDiagramPlace: null,
  isAutosaveOn: true,
  lastSavePlace: null,
};

const newDiagramPlaces: NewDiagramPlace[] = ["device", "browser", "later"];
const savePlaces: SavePlace[] = ["device", "browser", "download"];

function readStoredPreferences(storage: PreferencesStorage | null): StoredPreferences {
  let stored: unknown;
  try {
    const storedText = storage?.getItem(savingPreferencesStorageKey) ?? null;
    stored = storedText ? JSON.parse(storedText) : null;
  } catch {
    stored = null;
  }
  if (typeof stored !== "object" || stored === null) {
    return { ...defaults };
  }
  const fields = stored as Partial<Record<keyof StoredPreferences, unknown>>;
  return {
    newDiagramPlace: newDiagramPlaces.includes(fields.newDiagramPlace as NewDiagramPlace)
      ? (fields.newDiagramPlace as NewDiagramPlace)
      : defaults.newDiagramPlace,
    isAutosaveOn:
      typeof fields.isAutosaveOn === "boolean" ? fields.isAutosaveOn : defaults.isAutosaveOn,
    lastSavePlace: savePlaces.includes(fields.lastSavePlace as SavePlace)
      ? (fields.lastSavePlace as SavePlace)
      : defaults.lastSavePlace,
  };
}

/** This browser's local storage, or null where it is blocked. */
export function browserStorage(): PreferencesStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export class SavingPreferences {
  /** Null until something is chosen in Preferences; a new diagram then opens unsaved, as with "later". */
  newDiagramPlace = $state<NewDiagramPlace | null>(null);
  isAutosaveOn = $state(true);
  /** The place Save as used last (PG-11.2); null before the first Save as in this browser. */
  lastSavePlace = $state<SavePlace | null>(null);

  readonly #storage: PreferencesStorage | null;

  constructor(storage: PreferencesStorage | null = browserStorage()) {
    this.#storage = storage;
    const stored = readStoredPreferences(storage);
    this.newDiagramPlace = stored.newDiagramPlace;
    this.isAutosaveOn = stored.isAutosaveOn;
    this.lastSavePlace = stored.lastSavePlace;
  }

  update(changes: Partial<StoredPreferences>): void {
    if (changes.newDiagramPlace !== undefined) {
      this.newDiagramPlace = changes.newDiagramPlace;
    }
    if (changes.isAutosaveOn !== undefined) {
      this.isAutosaveOn = changes.isAutosaveOn;
    }
    if (changes.lastSavePlace !== undefined) {
      this.lastSavePlace = changes.lastSavePlace;
    }
    this.#write();
  }

  #write(): void {
    const stored: StoredPreferences = {
      newDiagramPlace: this.newDiagramPlace,
      isAutosaveOn: this.isAutosaveOn,
      lastSavePlace: this.lastSavePlace,
    };
    try {
      this.#storage?.setItem(savingPreferencesStorageKey, JSON.stringify(stored));
    } catch {
      // Storage can be blocked (private windows); the answers then last for this visit only.
    }
  }
}

/** This device only where the File System Access API exists (D8). */
export function newDiagramPlaceChoices(canWriteFiles: boolean): NewDiagramPlace[] {
  return canWriteFiles ? ["device", "browser", "later"] : ["browser", "later"];
}
