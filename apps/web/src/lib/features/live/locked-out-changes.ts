// The changes that a lock by somebody else kept out of the diagram (DM-12.6): made at the same moment,
// without a network, or on a page before this one. The list of refused changes names them, and Save as a
// copy makes a diagram of their own from what is kept here, as it was just before the lock.
import type { LiveBatchMessage, LiveUnsentCode, Operation } from "@dbtablesketch/core-protocol";

import { diagramLockMessages } from "#lib/i18n/diagram-lock-messages.ts";
import { liveMessages } from "#lib/i18n/live-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { unlockDocument } from "#lib/storage/diagram-document.ts";

/** A change that reached the core only after the lock. */
type LateChange = { label: string; operations: Operation[] };

/** The document with the person's changes. */
export type LockedOutDocument = {
  /** As it was just before the lock; null when only the open one is there. */
  bytes: ArrayBuffer | null;
  /** What was changed after that, oldest first. */
  lateChanges: readonly LateChange[];
};

/** What the editor had just before the lock. */
export type BeforeLock = {
  bytes: ArrayBuffer | null;
  /** Typed code that no change has; null without any. */
  unsentCode: LiveUnsentCode | null;
};

/** Whether a change was refused because of the lock: the core's code, or the server's. */
export function isLockCode(code: string): boolean {
  return code === "locked" || code === "diagram_locked";
}

/** Whether the batch locks the diagram or unlocks it; null when it does neither. */
export function lockSetBy(message: LiveBatchMessage): boolean | null {
  let isLocked: boolean | null = null;
  for (const operation of message.operations ?? []) {
    if (operation.op === "diagram.lock") {
      isLocked = operation.locked;
    }
  }
  return isLocked;
}

/** Why a change is not in the diagram: who locked it, when that is known. */
export function lockReason(person: string | null): string {
  return person === null ? diagramLockMessages.diagramIsLocked : liveMessages.lock.locked(person);
}

/** What was typed, without the text around it. */
export function typedTextOf(unsentCode: LiveUnsentCode): string | null {
  const typed = unsentCode.changes
    .map(({ insert }) => insert)
    .filter((insert) => insert.trim() !== "")
    .join("\n");
  return typed === "" ? null : typed;
}

/** Opens the document with the person's changes in a core session of its own, for a copy of it. */
export async function openLockedOut(
  { bytes, lateChanges }: LockedOutDocument,
  ports: {
    /** The open diagram, in place of the bytes that are not there. */
    openSession: Pick<CoreSession, "serialize">;
    startSession: () => Promise<CoreSession>;
  },
): Promise<CoreSession> {
  const document = bytes ?? (await ports.openSession.serialize({ markSaved: false }));
  const session = await ports.startSession();
  try {
    await session.open(unlockDocument(document));
    for (const { label, operations } of lateChanges) {
      await session.apply(label, operations);
    }
    return session;
  } catch (error) {
    session.close();
    throw error;
  }
}
