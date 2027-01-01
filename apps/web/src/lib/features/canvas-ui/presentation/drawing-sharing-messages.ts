// The words about drawing together while presenting (RT-09).

/** "Sara", "Sara and Omar", "Sara, Omar and Lina", then "Sara, Omar and 2 others". */
function listNames(names: readonly string[]): string {
  const shownNames = names.length > 3 ? names.slice(0, 2) : names.slice(0, -1);
  const last = names.length > 3 ? `${names.length - 2} others` : (names.at(-1) ?? "");
  return shownNames.length === 0 ? last : `${shownNames.join(", ")} and ${last}`;
}

export const drawingSharingMessages = {
  shareMine: "Share my drawings",
  /** In the bar, about the others. */
  areSharing: (names: readonly string[]) =>
    names.length === 1
      ? `${listNames(names)} shares their drawings`
      : `${listNames(names)} share their drawings`,
  /** For a screen reader (RT-09.5). */
  started: (names: readonly string[]) => `${listNames(names)} started sharing drawings.`,
  stopped: (names: readonly string[]) => `${listNames(names)} stopped sharing drawings.`,
  tooManyDrawings: "There are too many drawings to share.",
};
