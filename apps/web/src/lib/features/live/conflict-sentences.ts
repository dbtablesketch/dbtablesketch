// What became of changes that met somebody else's at the same moment, a sentence for each (RT-01.4 to
// RT-01.6, RT-05.5; decision D26, Conflicts). The core has the names and the values; who did it is
// told by name only.
import type {
  Id,
  LiveBatchMessage,
  LiveConflictObject,
  LiveNotApplied,
  LiveReplacedChange,
} from "@dbtablesketch/core-protocol";

import { liveMessages } from "#lib/i18n/live-messages.ts";

import type { Conflict } from "./conflict-notice.ts";
import { fieldText, objectText, valueText } from "./conflict-values.ts";
import { isLockCode, lockReason } from "./locked-out-changes.ts";
import type { LiveReceived } from "./live-session.svelte.ts";
import { shortened } from "./typed-text.ts";

/** Who edits the diagram, as far as the messages told. */
export type KnownPeople = {
  /** The person here; null before a change of theirs was confirmed. */
  ownUserId: Id | null;
  /** The name of somebody whose change came in; null for anybody else. */
  nameOf: (userId: Id) => string | null;
};

const texts = liveMessages.conflicts;
/** The longest name a version may have; the operation could bring any text. */
const longestVersionName = 100;
/** An id as the app makes them, which no sentence may show. */
const idPattern = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i;

/** The name in a sentence: never an email, and never empty. */
export function personName(userId: Id | null, name: string | null): string {
  if (userId === null) {
    return liveMessages.deletedAccount;
  }
  return name === null || name.trim() === "" ? liveMessages.somebody : name;
}

/** The name of the version that the change put in the diagram's place; null for any other change. */
export function restoredVersionOf(message: LiveBatchMessage): string | null {
  for (const operation of message.operations ?? []) {
    if (operation.op === "document.replace" && operation.restored_version) {
      return shortened(operation.restored_version, longestVersionName);
    }
  }
  return null;
}

/**
 * What the person has to be told of a message of the server's, each thing once. Of somebody else's
 * Restore that is one sentence, with every text of the person's that went with it.
 */
export function conflictsOf(received: LiveReceived, people: KnownPeople): Conflict[] {
  const conflicts = singleConflictsOf(received, people);
  const { message, isOwn } = received;
  const versionName = message.type === "batch" && !isOwn ? restoredVersionOf(message) : null;
  if (message.type !== "batch" || versionName === null) {
    return conflicts;
  }
  const person = personName(message.user_id, message.user_name);
  const lostTexts = conflicts.flatMap(({ lostText }) => (lostText === null ? [] : [lostText]));
  const lostText = lostTexts.length === 0 ? null : lostTexts.join("\n\n");
  return [{ text: texts.restored(person, versionName), lostText, isLostTextUnsaid: true }];
}

function singleConflictsOf(received: LiveReceived, people: KnownPeople): Conflict[] {
  const conflicts = [
    ...received.notApplied.map((notApplied) => notAppliedConflict(notApplied, people)),
    ...replacedConflicts(received, people),
  ];
  const conflictByText = new Map<string, Conflict>();
  for (const conflict of conflicts) {
    const known = conflictByText.get(conflict.text);
    // Several changes that went with one table are one sentence, and every text in them is kept.
    const lostTexts = [known?.lostText, conflict.lostText].filter(
      (text) => typeof text === "string",
    );
    const lostText = lostTexts.length === 0 ? null : lostTexts.join("\n\n");
    conflictByText.set(conflict.text, { ...conflict, lostText });
  }
  return [...conflictByText.values()];
}

function replacedConflicts(received: LiveReceived, people: KnownPeople): Conflict[] {
  const { message, isOwn, replaced } = received;
  if (message.type !== "batch") {
    return [];
  }
  if (isOwn) {
    return replaced.flatMap((change) => {
      const { user_id: userId } = change;
      const person = personName(userId, userId === null ? null : people.nameOf(userId));
      return replacedConflict(change, person, true);
    });
  }
  const { ownUserId } = people;
  if (ownUserId === null) {
    return [];
  }
  const person = personName(message.user_id, message.user_name);
  return replaced
    .filter((change) => change.user_id === ownUserId)
    .flatMap((change) => replacedConflict(change, person, false));
}

/** `isMineKept`: the person's own change took the place of the other's, and not the other way. */
function replacedConflict(
  change: LiveReplacedChange,
  person: string,
  isMineKept: boolean,
): Conflict[] {
  const { field, before, after, deleted, names } = change;
  const isTextLost = !isMineKept && isWrittenText(field, before);
  const lostText = isTextLost ? before : null;
  if (deleted !== undefined) {
    return [{ text: deletionText(change, person, isMineKept), lostText, isLostTextUnsaid: true }];
  }
  if (field === null || JSON.stringify(before) === JSON.stringify(after)) {
    // Both wanted the same.
    return [];
  }
  const what = fieldText(change);
  const valueBefore = valueText(field, before, names);
  const valueAfter = valueText(field, after, names);
  if (valueBefore === null || valueAfter === null || valueBefore === valueAfter) {
    const describe = isMineKept ? texts.theirsReplacedWhole : texts.yoursReplacedWhole;
    return [{ text: describe(person, what), lostText, isLostTextUnsaid: true }];
  }
  const text = isMineKept
    ? texts.theirsReplaced(person, what, valueBefore, valueAfter)
    : texts.yoursReplaced(person, what, valueAfter, valueBefore);
  return [{ text, lostText }];
}

function deletionText(
  { object, deleted }: LiveReplacedChange,
  person: string,
  isMineKept: boolean,
): string {
  if (deleted?.kind === "diagram") {
    return isMineKept
      ? texts.diagramReplacedWithTheirs(person)
      : texts.diagramReplacedWithYours(person);
  }
  const what = objectText(deleted ?? object);
  return isMineKept ? texts.deletedWithTheirs(person, what) : texts.deletedWithYours(person, what);
}

/** Whether the value is a text that somebody wrote, and not a word of the app's or an id. */
function isWrittenText(field: string | null, value: unknown): value is string {
  const writtenFields = [
    "name",
    "alias",
    "comment",
    "content",
    "description",
    "expression",
    "cell",
  ];
  return (
    field !== null && writtenFields.includes(field) && typeof value === "string" && value !== ""
  );
}

function notAppliedConflict(notApplied: LiveNotApplied, people: KnownPeople): Conflict {
  const reason = reasonText(notApplied, people);
  const { label, turned, written_text: writtenText } = notApplied;
  if (notApplied.is_code_kept) {
    const cause = codeConflictCause(notApplied, people);
    const text = cause === null ? texts.codeNotApplied(reason) : texts.codeNoLongerFits(cause);
    return { text, lostText: null };
  }
  const nameStep = { undo: texts.undoOf, redo: texts.redoOf, step: texts.step }[turned ?? "step"];
  const text = texts.notApplied(nameStep(label), reason);
  return { text, lostText: writtenText ?? null, isLostTextUnsaid: true };
}

/** Who did what to the code that was refused (RT-06.4); null when it is nobody else's doing. */
function codeConflictCause({ code, details }: LiveNotApplied, people: KnownPeople): string | null {
  const object = details?.object as LiveConflictObject | undefined;
  const userId = typeof details?.user_id === "string" ? details.user_id : null;
  if (code !== "code_conflict" || (object === undefined && userId === null)) {
    return null;
  }
  const person = personName(userId, userId === null ? null : people.nameOf(userId));
  return object === undefined
    ? texts.changedSameCode(person)
    : texts.didToObject[object.change](person, objectText(object));
}

function reasonText(
  { code, message, details, deleted, turned }: LiveNotApplied,
  people: KnownPeople,
): string {
  const userId = typeof details?.user_id === "string" ? details.user_id : null;
  const name = userId === null ? null : people.nameOf(userId);
  if (isLockCode(code)) {
    return lockReason(name === null ? null : personName(userId, name));
  }
  const person = personName(userId, name);
  if (deleted !== undefined) {
    return deleted.kind === "diagram"
      ? texts.diagramReplaced(person)
      : texts.deleted(person, objectText(deleted));
  }
  if (code === "not_found") {
    return texts.isGone;
  }
  if (turned !== undefined && code === "conflict" && userId !== null) {
    return texts.changedToo(person);
  }
  const reason = idPattern.test(message) || message === "" ? texts.noLongerFits : message;
  const sentence = /[.!?]$/.test(reason) ? reason : `${reason}.`;
  return userId === null ? sentence : `${sentence} ${texts.changedToo(person)}`;
}
