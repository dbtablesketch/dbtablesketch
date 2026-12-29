// What the tools for an agent in the browser say (MC-08), loaded with them only. An agent reads
// these, so each answer says what to do next.
const tables = (count: number) => (count === 1 ? "1 table" : `${count} tables`);

export const agentToolMessages = {
  toolGone:
    "The page or the diagram that offered this tool is no longer open, and nothing was done. List the tools of the page again and call one of those.",
  toolFailed: (reason: string) =>
    `The tool stopped: ${reason} Look at the page before you call it again.`,
  openSchema: {
    description:
      "Shows a database schema you wrote as a diagram the person can look at, edit and save. Use it when the person asks for a new database design or diagram. Give the schema as exactly one of ddl, dbml and patch.",
    fields: {
      ddl: "The schema as SQL: CREATE TABLE statements and what belongs to them.",
      dbml: "The schema as DBML.",
      patch:
        'The schema as changes to an empty diagram, { "ops": [...] }, which can also place tables and add groups and notes. The format: https://shibbir.me/dbtablesketch/schema-patch-contract.json',
      dialect:
        "The database the schema is for. Left out, it is detected from the SQL or DBML. A diagram that is already open keeps its own.",
    },
    /** The title of the log the person sees when something was not kept. */
    logTitle: "Diagram opened by an agent in your browser",
    openedNew: (tableCount: number, dialectName: string) =>
      `Opened as a new ${dialectName} diagram with ${tables(tableCount)}. Nothing is saved yet: the person saves the diagram to keep it.`,
    filledOpen: (tableCount: number, dialectName: string) =>
      `The open ${dialectName} diagram was empty and now has ${tables(tableCount)}. It was one step, so one undo takes it back.`,
    notKept: {
      title: (count: number) => `Not kept as written (${count}):`,
      entry: (line: number | null, text: string) =>
        line === null ? `- ${text}` : `- Line ${line}: ${text}`,
      skipped: (statement: string) => `skipped ${statement}`,
      more: (count: number) => `- and ${count} more`,
    },
    notOpened: (reason: string) =>
      `${reason}\nNothing was opened. Correct the schema and call open_schema again.`,
    notEmpty:
      "The open diagram has objects, so nothing was opened. Call suggest_changes to show the person changes to it.",
    signInFirst:
      "Nothing was opened, because the person has to sign in before they can make a diagram here. Ask them to sign in, then call open_schema again.",
    busy: "Another schema is being opened, and this one was not. Look at the page when that call has answered.",
    unknownField: (field: string) =>
      `There is no field "${field}". Give one of ddl, dbml and patch, and dialect if you want.`,
    notOneSchema: (givenKinds: readonly string[]) =>
      givenKinds.length === 0
        ? "Give the schema as one of ddl, dbml and patch."
        : `Give the schema once: this call has ${givenKinds.join(" and ")}.`,
    wrongType: (field: string) =>
      field === "patch"
        ? 'The field "patch" has to be an object, { "ops": [...] }.'
        : `The field "${field}" has to be a text.`,
    emptyText: (field: string) => `The field "${field}" is empty.`,
    unknownDialect: (names: readonly string[]) =>
      `The field "dialect" has to be one of ${names.join(", ")}.`,
  },
  suggestChanges: {
    description:
      "Shows the person changes to the open diagram that you suggest: what would be added, changed and removed. It changes nothing by itself: only the person can apply them. Use it when the person asks to add to or change the diagram that is open.",
    fields: {
      title: "What the changes are for, in a few words. The person reads it above them.",
      patch:
        'The changes, { "ops": [...] }, by the ids that get_schema answers with with_ids. For what you add choose ids of your own, which are replaced. Only what the review can show is taken: the name, settings, database and sample rows of the diagram stay as they are. The format: "proposal" in https://shibbir.me/dbtablesketch/schema-patch-contract.json',
    },
    /** The name of the undo step of what the person applied. */
    undoLabel: "Apply changes from an agent",
    shown: (counts: string) =>
      `The person now sees your changes in a review over the diagram: ${counts}. The diagram is as it was. The person decides whether to apply them, and this tool does not say what they decided: ask them, or read the diagram again.`,
    shownWithoutChanges:
      "The review is open, but there is nothing in it to apply: the diagram has all of this already. The diagram is as it was.",
    reviewOpen:
      "Other changes are waiting for the person's decision, so yours were not shown, and those stay. Ask the person to apply or close them, then call suggest_changes again.",
    doesNotRun: (reason: string, place: number, operationName: string) =>
      `${reason}\nChange ${place} is the operation ${operationName}, counted from 1 in ops. Nothing was shown, and the diagram is as it was. Correct the patch and call suggest_changes again.`,
    notShown: (reason: string) =>
      `${reason}\nYour changes were not shown, and the diagram is as it was.`,
    unknownField: (field: string) => `There is no field "${field}". Give title and patch.`,
    wrongTitle: (longestTitle: number) =>
      `The field "title" has to be a text of 1 to ${longestTitle} characters.`,
  },
};
