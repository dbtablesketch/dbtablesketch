// The words of live editing on a server (RT-01 to RT-07).
export const liveMessages = {
  /** Under Autosave in Diagram settings while the diagram is live (RT-07.2). */
  autosaveWhileLive: "Changes are saved as you make them.",
  /** No live connection can be opened, as behind a proxy that takes none (RT-07.7). */
  unavailable: "Live editing is not available. You see the changes of others after a reload.",
  changeTooLarge: "This change is larger than this server takes.",
  /** After coming back with changes that waited (RT-04.5): each has its name and the reason. */
  refusedChanges: {
    title: "Some of your changes met somebody else's",
    description: "Everything else you changed while you were away is in the diagram.",
    /** In its place when the diagram was locked at that moment (DM-12.6). */
    descriptionWhenLocked:
      "The diagram was locked before your last changes reached it. Save as a copy keeps them in a new diagram, which is not locked.",
    saveAsCopy: "Save as a copy",
    copyWritten: "Copy text",
    copyAllWritten: "Copy all your texts",
    close: "Close",
  },
  /** Somebody else locked or unlocked the diagram (DM-12.5). */
  lock: {
    locked: (person: string) => `${person} locked this diagram.`,
    unlocked: (person: string) => `${person} unlocked this diagram.`,
  },
  /** More than a day away with changes that wait (RT-04.6). */
  changedWhileAway: {
    title: "This diagram changed while you were away.",
    description:
      "You were away for too long for your changes to be added to it, so none of them was sent.",
  },
  /** The server has another version of the app (RT-04.8). */
  appUpdated: {
    label: "Update",
    title: "DBTableSketch was updated.",
    changes: "Your changes are kept in this browser and sent after reloading.",
    reload: "Reload",
    notKept: "Your browser did not keep your changes, so the page was not reloaded.",
    notKeptHint: "Export the diagram to keep them.",
  },
  /** The changes of an earlier page, when the person wants them back. */
  keptSent: "Your changes are added to the diagram.",
  /** Typed code of an earlier page is in the code editor again (RT-06.2). */
  keptCodeBack: "Your code is back in the editor.",
  /** The part of it whose lines somebody else changed since. */
  unplacedCode: {
    title: "Some of your code has no place any more",
    description: "Somebody else changed the same lines since you typed this. Copy what you need.",
    code: "Your code",
    copy: "Copy text",
    close: "Close",
  },
  /** Who made a change, when their account is gone and when they gave no name. */
  deletedAccount: "Deleted account",
  somebody: "Somebody",
  /** Somebody else deleted what the person had open or held (RT-01.8). */
  deletedByOthers: {
    one: (person: string, kind: "table" | "column" | "relationship" | "group" | "note") =>
      `${person} deleted this ${kind}.`,
    several: (person: string, count: number) =>
      `${person} deleted ${count} of the objects you had selected.`,
    typed: (text: string) => `You were typing: ${text}`,
    copyTyped: "Copy text",
    typedCopied: "Text copied",
    typedNotCopied: "The text could not be copied",
  },
  /** Two people changed something at the same moment (RT-01.4 to RT-01.6, RT-05.5). */
  conflicts: {
    /** In place of everything else about that change (RT-07.6). */
    restored: (person: string, versionName: string) =>
      `${person} restored the version ${versionName}.`,
    yoursReplaced: (person: string, field: string, theirs: string, yours: string) =>
      `${person} set ${field} to ${theirs} at the same moment. Yours was ${yours}.`,
    theirsReplaced: (person: string, field: string, theirs: string, yours: string) =>
      `${person} set ${field} to ${theirs} at the same moment. Yours, ${yours}, took its place.`,
    /** For values that no short text can say. */
    yoursReplacedWhole: (person: string, field: string) =>
      `${person} changed ${field} at the same moment, in place of your change.`,
    theirsReplacedWhole: (person: string, field: string) =>
      `${person} changed ${field} at the same moment. Your change took its place.`,
    deletedWithYours: (person: string, object: string) =>
      `${person} deleted ${object} at the same moment, with your change to it.`,
    deletedWithTheirs: (person: string, object: string) =>
      `${person} changed ${object} at the same moment. You deleted it with that change.`,
    diagramReplacedWithYours: (person: string) =>
      `${person} replaced the whole diagram at the same moment, with your changes.`,
    diagramReplacedWithTheirs: (person: string) =>
      `${person} changed the diagram at the same moment. Yours took the place of all of it.`,
    notApplied: (step: string, reason: string) => `${step} was not applied: ${reason}`,
    codeNotApplied: (reason: string) =>
      `Your code was not applied and stays in the editor: ${reason}`,
    /** The code was right alone, and is not after somebody else's change (RT-06.4). */
    codeNoLongerFits: (cause: string) => `Your code no longer fits: ${cause}`,
    didToObject: {
      added: (person: string, object: string) => `${person} added ${object}.`,
      deleted: (person: string, object: string) => `${person} deleted ${object}.`,
      renamed: (person: string, object: string) => `${person} renamed ${object}.`,
    },
    changedSameCode: (person: string) => `${person} changed the same code at the same moment.`,
    step: (label: string) => `"${label}"`,
    undoOf: (label: string) => `Undo of "${label}"`,
    redoOf: (label: string) => `Redo of "${label}"`,
    deleted: (person: string, object: string) => `${person} deleted ${object}.`,
    diagramReplaced: (person: string) => `${person} replaced the whole diagram.`,
    changedToo: (person: string) => `${person} changed it at the same moment.`,
    isGone: "What it needs is not there any more.",
    noLongerFits: "It does not fit the diagram any more.",
    more: (count: number) => `And ${count} more.`,
    written: (text: string) => `You wrote: ${text}`,
    nothing: "nothing",
    yes: "yes",
    no: "no",
    aDeletedOne: "a deleted one",
    something: "something",
    theDiagram: "the diagram",
    /** With its kind, for something without a name or whose name is what was changed. */
    unnamed: (kind: string, table: string | undefined) =>
      `${/^[aeiou]/.test(kind) ? "an" : "a"} ${kind}${table === undefined ? "" : ` of ${table}`}`,
    named: (kind: string, name: string) => `the ${kind} ${name}`,
    fieldOf: (field: string, object: string) => `${field} of ${object}`,
    cell: (column: string, row: number, table: string) =>
      `the value of ${column} in row ${row} of ${table}`,
    setting: (setting: string) => `the setting ${setting}`,
    otherField: (field: string) => `the ${field}`,
    /** What a field is called; one that is not here goes by its name in the file. */
    fields: {
      auto_increment: "Auto increment",
      from: "the foreign key",
      from_optional: "Optional at the foreign key",
      group_id: "the group",
      nullable: "Nullable",
      parts: "the columns",
      primary_key: "Primary key",
      records: "the sample data",
      schema_id: "the schema",
      to: "the referenced column",
      to_optional: "Optional at the referenced column",
      unique: "Unique",
      unsigned: "Unsigned",
      content: "the text",
      dialect: "the database",
    } as Record<string, string>,
  },
};
