// What the editor remembers beside the diagrams, such as its panels and a diagram's view: short texts by
// name, in this browser's local storage. A page that keeps nothing gives the editor a memory of its own
// (AppStorage.rememberedValues).
export type RememberedValues = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** This browser's local storage, or null where it is blocked. */
export function browserRememberedValues(): RememberedValues | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
