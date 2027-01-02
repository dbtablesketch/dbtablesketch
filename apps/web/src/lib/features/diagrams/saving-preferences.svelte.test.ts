// Where new diagrams are saved, autosave and the place Save as used last, remembered in this browser
// (PG-11.2, PG-11.4, PG-17.2).
import { describe, expect, test } from "vitest";

import {
  newDiagramPlaceChoices,
  SavingPreferences,
  savingPreferencesStorageKey,
} from "./saving-preferences.svelte.ts";

function memoryStorage(initial: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initial));
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  };
}

describe("saving preferences", () => {
  test("PG-11.4 no place is chosen at first, and a chosen one is remembered in this browser", () => {
    const storage = memoryStorage();
    const preferences = new SavingPreferences(storage);
    expect(preferences.newDiagramPlace).toBeNull();
    for (const place of ["device", "browser", "later"] as const) {
      preferences.update({ newDiagramPlace: place });
      expect(new SavingPreferences(storage).newDiagramPlace).toBe(place);
    }
    expect(JSON.parse(storage.entries.get(savingPreferencesStorageKey) ?? "{}")).toEqual({
      newDiagramPlace: "later",
      isAutosaveOn: true,
      lastSavePlace: null,
    });
  });

  test("PG-11.4 what an earlier version stored stays valid, and its question is ignored", () => {
    for (const isFirstVisitQuestionOn of [true, false, "yes", null]) {
      const preferences = new SavingPreferences(
        memoryStorage({
          [savingPreferencesStorageKey]: JSON.stringify({
            newDiagramPlace: "device",
            isFirstVisitQuestionOn,
            isAutosaveOn: false,
            lastSavePlace: "browser",
          }),
        }),
      );
      expect(preferences.newDiagramPlace).toBe("device");
      expect(preferences.isAutosaveOn).toBe(false);
      expect(preferences.lastSavePlace).toBe("browser");
    }
  });

  test("PG-17.2 autosave is on by default and remembered", () => {
    const storage = memoryStorage();
    const preferences = new SavingPreferences(storage);
    expect(preferences.isAutosaveOn).toBe(true);
    preferences.update({ isAutosaveOn: false });
    expect(new SavingPreferences(storage).isAutosaveOn).toBe(false);
  });

  test("PG-11.2 the place used last is remembered in this browser", () => {
    const storage = memoryStorage();
    const preferences = new SavingPreferences(storage);
    expect(preferences.lastSavePlace).toBeNull();
    preferences.update({ lastSavePlace: "download" });
    expect(new SavingPreferences(storage).lastSavePlace).toBe("download");
    const badPlace = new SavingPreferences(
      memoryStorage({ [savingPreferencesStorageKey]: JSON.stringify({ lastSavePlace: "moon" }) }),
    );
    expect(badPlace.lastSavePlace).toBeNull();
  });

  test("bad stored answers fall back to the defaults field by field", () => {
    const notJson = new SavingPreferences(
      memoryStorage({ [savingPreferencesStorageKey]: "not json" }),
    );
    expect(notJson.newDiagramPlace).toBeNull();
    expect(notJson.isAutosaveOn).toBe(true);

    const halfStored = new SavingPreferences(
      memoryStorage({
        [savingPreferencesStorageKey]: JSON.stringify({
          newDiagramPlace: "moon",
          isAutosaveOn: false,
        }),
      }),
    );
    expect(halfStored.newDiagramPlace).toBeNull();
    expect(halfStored.isAutosaveOn).toBe(false);
  });

  test("a storage that throws keeps the answers for this visit", () => {
    const preferences = new SavingPreferences({
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    preferences.update({ isAutosaveOn: false });
    expect(preferences.isAutosaveOn).toBe(false);
  });

  test("This device is offered only where files can be written", () => {
    expect(newDiagramPlaceChoices(true)).toEqual(["device", "browser", "later"]);
    expect(newDiagramPlaceChoices(false)).toEqual(["browser", "later"]);
  });
});
