// The text of a link with changes (PG-04.3), also when it is pasted into Import (AL-01.4):
// `{ "ops": [...] }`, a list of the core's operations with ids the writer chose, and the `version`
// of the format when it has one (AL-03.4). Only its shape is checked here; the core checks each
// change.
import type { Operation } from "@dbtablesketch/core-protocol";

import { CoreRequestError } from "#lib/core";
import { diagramLinkMessages } from "#lib/i18n/diagram-link-messages.ts";

/** The import limit (IM-06.2), which the core cannot check, since it gets the changes read. */
export const largestTextBytes = 10 * 1024 * 1024;

/** Far deeper than any change goes; the core drops a message nested over its own limit. */
export const deepestNesting = 64;

/** The version of the patch format this app reads, as the published contract names it (AL-03.4). */
const patchVersion = 1;

export type LinkChanges = { ok: true; operations: Operation[] } | { ok: false; message: string };

function isNestedDeeperThan(value: unknown, levels: number): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (
    levels === 0 || Object.values(value).some((inner) => isNestedDeeperThan(inner, levels - 1))
  );
}

const hasName = (operation: unknown): boolean =>
  typeof (operation as { op?: unknown } | null)?.op === "string";

/** Whether the content names another version than the one this app reads; without one it is 1. */
function isOfOtherVersion(content: unknown): boolean {
  const version = (content as { version?: unknown } | null)?.version;
  return version !== undefined && version !== patchVersion;
}

export type ChangesWords = Pick<
  typeof diagramLinkMessages.changes,
  "notJson" | "wrongShape" | "otherVersion" | "tooDeep"
>;

/**
 * The text's operations, or what is wrong with it in words: those for a link unless given. When it
 * continues other changes, `changesBefore` is how many there are, so a change is named by its place
 * among all.
 */
export function readLinkChanges(
  text: string,
  words: ChangesWords = diagramLinkMessages.changes,
  changesBefore = 0,
): LinkChanges {
  const changes = { ...diagramLinkMessages.changes, ...words };
  if (new TextEncoder().encode(text).byteLength > largestTextBytes) {
    return { ok: false, message: changes.tooLarge };
  }
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch (error) {
    return { ok: false, message: changes.notJson((error as Error).message) };
  }
  // Before anything else of it is read: a later version may have changes this app does not know.
  if (isOfOtherVersion(content)) {
    return { ok: false, message: changes.otherVersion };
  }
  const operations = (content as { ops?: unknown } | null)?.ops;
  const hasOnlyKnownFields =
    Array.isArray(operations) &&
    Object.keys(content as object).every((field) => field === "ops" || field === "version");
  if (!hasOnlyKnownFields || operations.length === 0) {
    return { ok: false, message: changes.wrongShape };
  }
  const unnamedIndex = operations.findIndex((operation) => !hasName(operation));
  if (unnamedIndex !== -1) {
    return { ok: false, message: changes.failed(changesBefore + unnamedIndex + 1, changes.noName) };
  }
  if (isNestedDeeperThan(operations, deepestNesting)) {
    return { ok: false, message: changes.tooDeep };
  }
  return { ok: true, operations: operations as Operation[] };
}

/** Why the core made none of the changes: the failing one by its place from 1, and the reason. */
export function changesProblem(error: unknown): string | null {
  if (!(error instanceof CoreRequestError) || typeof error.details.op_index !== "number") {
    return null;
  }
  return diagramLinkMessages.changes.failed(error.details.op_index + 1, error.message);
}
