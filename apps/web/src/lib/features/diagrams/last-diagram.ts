// The diagram that was open last (PG-08.9), so opening the app without a diagram link reopens it.
// The playground on a server remembers its own (DiagramPlace.rememberedName). A diagram made from a
// template counts as open last only once something in it was changed (TP-01.3), so its id is kept
// apart until then.
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";

export const lastDiagramStorageKey = "dbtablesketch.last-diagram";
export const unchangedTemplatesStorageKey = "dbtablesketch.unchanged-template-diagrams";

type RememberingPlace = Pick<DiagramPlace, "rememberedName">;
type LastDiagramStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): LastDiagramStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function rememberLastDiagram(
  diagramId: string,
  place: RememberingPlace,
  storage = browserStorage(),
): void {
  try {
    storage?.setItem(place.rememberedName(lastDiagramStorageKey), diagramId);
  } catch {
    // Remembering is a convenience; a full or blocked storage is ignored.
  }
}

export function lastDiagramId(place: RememberingPlace, storage = browserStorage()): string | null {
  try {
    return storage?.getItem(place.rememberedName(lastDiagramStorageKey)) ?? null;
  } catch {
    return null;
  }
}

export function forgetLastDiagram(place: RememberingPlace, storage = browserStorage()): void {
  try {
    storage?.removeItem(place.rememberedName(lastDiagramStorageKey));
  } catch {
    // Ignored, as in rememberLastDiagram.
  }
}

/** The diagrams made from a template in which nothing was changed yet. */
function unchangedTemplateDiagramIds(
  place: RememberingPlace,
  storage: LastDiagramStorage | null,
): string[] {
  try {
    const storedText = storage?.getItem(place.rememberedName(unchangedTemplatesStorageKey));
    const diagramIds: unknown = JSON.parse(storedText ?? "[]");
    return Array.isArray(diagramIds) ? diagramIds.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function keepUnchangedTemplateDiagramIds(
  diagramIds: string[],
  place: RememberingPlace,
  storage: LastDiagramStorage | null,
): void {
  const key = place.rememberedName(unchangedTemplatesStorageKey);
  try {
    if (diagramIds.length === 0) {
      storage?.removeItem(key);
    } else {
      storage?.setItem(key, JSON.stringify(diagramIds));
    }
  } catch {
    // Ignored, as in rememberLastDiagram.
  }
}

/** Whether the diagram was made from a template and nothing in it was changed yet. */
export function isUnchangedTemplateDiagram(
  diagramId: string,
  place: RememberingPlace,
  storage = browserStorage(),
): boolean {
  return unchangedTemplateDiagramIds(place, storage).includes(diagramId);
}

/** Call when a template's diagram was made, before it opens. */
export function noteUnchangedTemplateDiagram(
  diagramId: string,
  place: RememberingPlace,
  storage = browserStorage(),
): void {
  const diagramIds = unchangedTemplateDiagramIds(place, storage);
  keepUnchangedTemplateDiagramIds([...diagramIds, diagramId], place, storage);
}

/** Call when a diagram was renamed or deleted outside the editor; answers whether it was unchanged. */
export function forgetUnchangedTemplateDiagram(
  diagramId: string,
  place: RememberingPlace,
  storage = browserStorage(),
): boolean {
  const diagramIds = unchangedTemplateDiagramIds(place, storage);
  if (!diagramIds.includes(diagramId)) {
    return false;
  }
  keepUnchangedTemplateDiagramIds(
    diagramIds.filter((id) => id !== diagramId),
    place,
    storage,
  );
  return true;
}

/** Call when the editor has opened a diagram: it is the last one, but for an unchanged template's. */
export function rememberOpenedDiagram(
  diagramId: string,
  place: RememberingPlace,
  storage = browserStorage(),
): void {
  if (!isUnchangedTemplateDiagram(diagramId, place, storage)) {
    rememberLastDiagram(diagramId, place, storage);
  }
}

/** Call after a change in the editor: the first one makes a template's diagram the last one. */
export function rememberChangedDiagram(
  diagramId: string,
  place: RememberingPlace,
  storage = browserStorage(),
): void {
  if (forgetUnchangedTemplateDiagram(diagramId, place, storage)) {
    rememberLastDiagram(diagramId, place, storage);
  }
}

/** The diagram to reopen: the remembered one when it is still saved here, else null (and forgotten). */
export function diagramToReopen(
  savedDiagramIds: readonly string[],
  place: RememberingPlace,
  storage = browserStorage(),
): string | null {
  const diagramId = lastDiagramId(place, storage);
  if (diagramId === null) {
    return null;
  }
  if (!savedDiagramIds.includes(diagramId)) {
    forgetLastDiagram(place, storage);
    return null;
  }
  return diagramId;
}
