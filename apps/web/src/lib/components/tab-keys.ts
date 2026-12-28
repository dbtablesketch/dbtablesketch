// The keys of a row of tabs: the arrows go around, Home and End go to the ends.

/** The place of the tab a key goes to, null for a key that is none of theirs. */
export function tabIndexAfterKey(key: string, index: number, tabCount: number): number | null {
  switch (key) {
    case "ArrowLeft":
      return (index - 1 + tabCount) % tabCount;
    case "ArrowRight":
      return (index + 1) % tabCount;
    case "Home":
      return 0;
    case "End":
      return tabCount - 1;
    default:
      return null;
  }
}
