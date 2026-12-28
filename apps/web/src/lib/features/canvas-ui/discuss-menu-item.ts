// Discuss in the canvas right-click menu (DS-02.1). Only an editor with discussions gives it, words
// and all, so the menu itself knows none of them (DS-07.6).

export type DiscussMenuItem = {
  label: string;
  /** Left out where the key would do something else. */
  shortcut?: string;
  /** Why it is disabled, null when it is not. */
  problem: string | null;
  run: () => void;
};

/** The item for what was right-clicked, undefined where there is none. */
export type FindDiscussMenuItem = (
  kind: "table" | "tables" | "group" | "note" | "relationship" | "canvas",
  targetId?: string,
) => DiscussMenuItem | undefined;
