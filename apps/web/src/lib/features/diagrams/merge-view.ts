// What the merge dialog shows (PG-19.3), in words already: the design preview and the editor each make
// it from what they have. `mine` is the open diagram, `other` what is in the file now, as the core
// calls them (`merge.review`, 09-core-interface.md); a person reads Mine and Theirs.

export type MergeSide = "mine" | "other";

/** Where the other version is: in the linked file, or saved in this browser by another tab (PG-19.6). */
export type ChangedPlace = "file" | "other_tab";

/** What a merge takes changes from, with its name in a sentence: the file's path, or "the other tab". */
export type MergeSource = { place: ChangedPlace; name: string };

type ConflictBasics = {
  /** The same for the same three documents, so that a choice finds its conflict again. */
  key: string;
  /** What the object is ("Column"). */
  kindName: string;
  /** Its name with its table's ("orders.status"). */
  objectName: string;
  /** What else the choice takes or leaves, in words, where no other line has it ("table posts"). */
  goesWith?: readonly string[];
};

/** One field changed to two values; an empty value is said in words ("none"). */
export type FieldConflict = ConflictBasics & {
  type: "field";
  fieldName: string;
  before: string;
  mine: string;
  other: string;
};

/** An object deleted on one side and changed on the other, with all that goes with it. */
export type DeleteConflict = ConflictBasics & {
  type: "delete";
  deletedBy: MergeSide;
  /** What the side that kept the object did, as it follows "The file has" ("2 new columns in it"). */
  whatChanged: string;
  /** Those changes by name. */
  changedNames: readonly string[];
};

/** Two changes that together break a rule, such as two primary keys; there is no value before. */
export type RuleConflict = ConflictBasics & {
  type: "rule";
  reason: string;
  mine: string;
  other: string;
};

export type MergeConflict = FieldConflict | DeleteConflict | RuleConflict;

/** The side taken for each conflict, by its key; one that is not in it takes mine (PG-19.3). */
export type MergeChoices = Readonly<Record<string, MergeSide>>;

export function chosenSide(choices: MergeChoices, conflictKey: string): MergeSide {
  return choices[conflictKey] ?? "mine";
}

/**
 * Why the two versions cannot be put together (PG-19.8), as `merge_refused` of the core names it, and for
 * code with errors whose code that is.
 */
export type MergeRefusal =
  | "other_diagram"
  | "newer_format"
  | "unreadable"
  | "other_is_locked"
  | "my_code_has_errors"
  | "other_code_has_errors";

/** What a merge dialog is closed with. */
export type MergeAnswer = "merge" | "overwrite" | "open_file_version" | "cancel";

/** What a merge brought in, for the message after it (PG-19.2). */
export type MergedChanges = {
  /** The file's path, "the other tab", or both, each once. */
  sourceNames: readonly string[];
  /**
   * How many changes, as compare counts them; 0 when only a name, settings, places or looks came in, and
   * null when nothing did and there is only code left out to tell of.
   */
  count: number | null;
  /** Both sides changed the code, so comments that only the other one's has were left out (PG-19.9). */
  isOtherTextLeftOut: boolean;
  /** How many undo steps it is: more than one for two places, or a file that changed again. */
  stepCount: number;
  /** The diagram as it was here before, for View. */
  before: ArrayBuffer;
};
