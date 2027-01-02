// Notices when somebody else deletes what a person has open or holds (RT-01.8). The core tells what is
// gone before the message that did it is answered, so the two are put together here: `note` looks at
// what is open just before the editor's state follows the change, and `tell` names the person.
import type { EventPayload, Id, LiveBatchMessage } from "@dbtablesketch/core-protocol";

import { personName } from "./conflict-sentences.ts";
import type { RemovalNotice, RemovedKind } from "./removal-notice.ts";

/** What is open in the editor. */
export type OpenObjects = {
  /** The kind of a table, a group or a note, as the editor still knows it. */
  kindOf: (id: Id) => RemovedKind | undefined;
  selectedIds: () => readonly Id[];
  selectedColumnId: () => Id | null;
  selectedRelationshipId: () => Id | null;
  isOpenInList: (tableId: Id) => boolean;
  /** What a first message is being written about (DS-05.5); its field says itself who deleted it. */
  discussedIds: () => readonly Id[];
  tellWhoDeleted: (discussedId: Id, person: string) => void;
  /** Whether a change of the person's own is on its way to the core. */
  isOwnChangePending: () => boolean;
  /** Takes what is typed about these objects out of its field; null for nothing. */
  takeTypedText: (removedIds: ReadonlySet<Id>) => string | null;
  show: (notice: RemovalNotice) => void;
};

type DiscussedRemoval = {
  id: Id;
  /** As in `Removal`. */
  isMaybeOwn: boolean;
};

type Removal = {
  /** What was open and is gone, all of one kind but for several selected objects. */
  ids: readonly Id[];
  kind: RemovedKind;
  typedText: string | null;
  /** It may be the person's own change that took it away. */
  isMaybeOwn: boolean;
};

export class RemovedObjects {
  readonly #open: OpenObjects;
  #removals: Removal[] = [];
  #discussedRemovals: DiscussedRemoval[] = [];

  constructor(open: OpenObjects) {
    this.#open = open;
  }

  /** The core changed the document; called before the editor's state follows. */
  note(change: Pick<EventPayload<"changed">, "removed">): void {
    if (change.removed.length === 0) {
      return;
    }
    const open = this.#open;
    const removedIds = new Set(change.removed);
    for (const discussedId of open.discussedIds()) {
      if (removedIds.has(discussedId)) {
        this.#discussedRemovals.push({ id: discussedId, isMaybeOwn: open.isOwnChangePending() });
      }
    }
    const found = this.#findOpen(removedIds, change.removed);
    if (found !== null) {
      const typedText = open.takeTypedText(removedIds);
      this.#removals.push({ ...found, typedText, isMaybeOwn: open.isOwnChangePending() });
    }
  }

  /** The document has this batch: tells what went with it, unless the person's own change did it. */
  tell(message: LiveBatchMessage, isOwn: boolean): void {
    const removals = this.#removals;
    const discussedRemovals = this.#discussedRemovals;
    this.#forget();
    if (isOwn || (removals.length === 0 && discussedRemovals.length === 0)) {
      return;
    }
    const content = JSON.stringify(message.operations ?? message.schema_change);
    const isInMessage = (ids: readonly Id[]) =>
      ids.some((id) => content.includes(JSON.stringify(id)));
    const person = personName(message.user_id, message.user_name);
    for (const { id, isMaybeOwn } of discussedRemovals) {
      if (!isMaybeOwn || isInMessage([id])) {
        this.#open.tellWhoDeleted(id, person);
      }
    }
    for (const { ids, kind, typedText, isMaybeOwn } of removals) {
      if (isMaybeOwn && !isInMessage(ids)) {
        continue;
      }
      this.#open.show({
        person,
        kind,
        count: ids.length,
        typedText,
      });
    }
  }

  /**
   * Forgets what went with a change that is told in one sentence, such as a Restore. Gives what the
   * person was typing about it.
   */
  takeTypedTexts(): string[] {
    const removals = this.#removals;
    this.#forget();
    return removals.flatMap(({ typedText }) => (typedText === null ? [] : [typedText]));
  }

  #forget(): void {
    this.#removals = [];
    this.#discussedRemovals = [];
  }

  /** The most of what is open: the selection, the table open in the list, a line, a column. */
  #findOpen(
    removedIds: ReadonlySet<Id>,
    removed: readonly Id[],
  ): Pick<Removal, "ids" | "kind"> | null {
    const open = this.#open;
    const selected = open.selectedIds().filter((id) => removedIds.has(id));
    const [firstId] = selected;
    if (firstId !== undefined) {
      return { ids: selected, kind: open.kindOf(firstId) ?? "table" };
    }
    const listedId = removed.find((id) => open.isOpenInList(id));
    if (listedId !== undefined) {
      return { ids: [listedId], kind: "table" };
    }
    const relationshipId = open.selectedRelationshipId();
    if (relationshipId !== null && removedIds.has(relationshipId)) {
      return { ids: [relationshipId], kind: "relationship" };
    }
    const columnId = open.selectedColumnId();
    if (columnId !== null && removedIds.has(columnId)) {
      return { ids: [columnId], kind: "column" };
    }
    return null;
  }
}
