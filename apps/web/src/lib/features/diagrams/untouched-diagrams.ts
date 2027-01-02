// New diagrams that were never saved and in which nothing was changed yet, so that a reload, Back and
// Forward open them again (PG-08.12). They are in this tab's session storage, written when the page is
// left: a recovery draft would outlast the tab and is for work somebody would miss. The playground on a
// server remembers its own (DiagramPlace.rememberedName).
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";
import { storageName } from "#lib/storage/storage-names.ts";

export const untouchedDiagramsStorageKey = storageName("dbtablesketch.untouched-diagrams");

/**
 * How many characters all of them may have: less than half of what a browser gives a tab, which other
 * pages need too. The ones left first go, and a larger diagram is not remembered.
 */
export const untouchedCharacterLimit = 2_000_000;

export type UntouchedDocument = {
  bytes: ArrayBuffer;
  /** Made from a link that holds a schema, so only Save stores it the first time (PG-04.4). */
  isLinkDraft: boolean;
};

type RememberingPlace = Pick<DiagramPlace, "rememberedName">;
type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type KeptDiagram = { diagramId: string; documentText: string; isLinkDraft: boolean };

function tabStorage(): TabStorage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function isKeptDiagram(value: unknown): value is KeptDiagram {
  const kept = value as Partial<KeptDiagram> | null;
  return typeof kept?.diagramId === "string" && typeof kept.documentText === "string";
}

/** The kept diagrams, the one left last at the end. */
function readKeptDiagrams(place: RememberingPlace, storage: TabStorage | null): KeptDiagram[] {
  try {
    const storedText = storage?.getItem(place.rememberedName(untouchedDiagramsStorageKey));
    const keptDiagrams: unknown = JSON.parse(storedText ?? "[]");
    return Array.isArray(keptDiagrams) ? keptDiagrams.filter(isKeptDiagram) : [];
  } catch {
    return [];
  }
}

function writeKeptDiagrams(
  keptDiagrams: KeptDiagram[],
  place: RememberingPlace,
  storage: TabStorage | null,
): void {
  const key = place.rememberedName(untouchedDiagramsStorageKey);
  try {
    if (keptDiagrams.length === 0) {
      storage?.removeItem(key);
    } else {
      storage?.setItem(key, JSON.stringify(keptDiagrams));
    }
  } catch {
    // Without it the address says that the diagram is not here, as in another browser.
  }
}

/** The diagram as this tab left it; null when it does not remember it. */
export function readUntouchedDiagram(
  diagramId: string,
  place: RememberingPlace,
  storage = tabStorage(),
): UntouchedDocument | null {
  const kept = readKeptDiagrams(place, storage).find((diagram) => diagram.diagramId === diagramId);
  if (kept === undefined) {
    return null;
  }
  const bytes = new TextEncoder().encode(kept.documentText).buffer as ArrayBuffer;
  return { bytes, isLinkDraft: kept.isLinkDraft === true };
}

/** Call when the page of an untouched diagram is left. */
export function keepUntouchedDiagram(
  diagramId: string,
  { bytes, isLinkDraft }: UntouchedDocument,
  place: RememberingPlace,
  storage = tabStorage(),
): void {
  const others = readKeptDiagrams(place, storage).filter((kept) => kept.diagramId !== diagramId);
  const keptDiagrams = [
    ...others,
    { diagramId, documentText: new TextDecoder().decode(bytes), isLinkDraft },
  ];
  let characterCount = keptDiagrams.reduce((sum, kept) => sum + kept.documentText.length, 0);
  while (characterCount > untouchedCharacterLimit) {
    characterCount -= keptDiagrams.shift()?.documentText.length ?? characterCount;
  }
  writeKeptDiagrams(keptDiagrams, place, storage);
}

/** Call when the page of a diagram is left that was changed, saved or moved. */
export function forgetUntouchedDiagram(
  diagramId: string,
  place: RememberingPlace,
  storage = tabStorage(),
): void {
  const keptDiagrams = readKeptDiagrams(place, storage);
  const others = keptDiagrams.filter((kept) => kept.diagramId !== diagramId);
  if (others.length !== keptDiagrams.length) {
    writeKeptDiagrams(others, place, storage);
  }
}
