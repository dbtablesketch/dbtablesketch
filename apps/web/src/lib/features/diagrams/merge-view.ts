// What the merge dialog shows (PG-19.3), in words already: the design preview and the editor each make
// it from what they have. `mine` is the open diagram, `other` what is in the file now, as the core
// calls them (`merge.review`, 09-core-interface.md); a person reads Mine and Theirs.

export type MergeSide = "mine" | "other";

type ConflictBasics = {
  /** The same for the same three documents, so that a choice finds its conflict again. */
  key: string;
  /** What the object is ("Column"). */
  kindName: string;
  /** Its name with its table's ("orders.status"). */
  objectName: string;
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
  /** What the side that kept the object did in it ("2 new columns"). */
  changesInIt: string;
  /** Those changes by name. */
  changedNames: readonly string[];
};

/** Two changes that together break a rule, such as one name used twice; there is no value before. */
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

/** Why the two versions cannot be put together (PG-19.8), as `merge_refused` of the core names it. */
export type MergeRefusal = "other_diagram" | "newer_format" | "unreadable" | "other_is_locked";
