// The diagrams made from a template in which nothing was changed yet: they open with the whole diagram
// in view (TP-01.2). The playground on a server remembers its own (DiagramPlace.rememberedName).
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";
import { storageName } from "#lib/storage/storage-names.ts";

export const unchangedTemplatesStorageKey = storageName(
  "dbtablesketch.unchanged-template-diagrams",
);

type RememberingPlace = Pick<DiagramPlace, "rememberedName">;
type TemplateNotesStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): TemplateNotesStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The diagrams made from a template in which nothing was changed yet. */
function unchangedTemplateDiagramIds(
  place: RememberingPlace,
  storage: TemplateNotesStorage | null,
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
  storage: TemplateNotesStorage | null,
): void {
  const key = place.rememberedName(unchangedTemplatesStorageKey);
  try {
    if (diagramIds.length === 0) {
      storage?.removeItem(key);
    } else {
      storage?.setItem(key, JSON.stringify(diagramIds));
    }
  } catch {
    // The note is a convenience; a full or blocked storage is ignored.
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

/** Call when a diagram was changed, renamed or deleted. */
export function forgetUnchangedTemplateDiagram(
  diagramId: string,
  place: RememberingPlace,
  storage = browserStorage(),
): void {
  const diagramIds = unchangedTemplateDiagramIds(place, storage);
  if (!diagramIds.includes(diagramId)) {
    return;
  }
  keepUnchangedTemplateDiagramIds(
    diagramIds.filter((id) => id !== diagramId),
    place,
    storage,
  );
}
