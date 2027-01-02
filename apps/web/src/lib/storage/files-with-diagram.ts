// Files that are something else and hold a diagram: an exported image (EX-13.4) or HTML file
// (EX-14.5). Everything that takes a file from the computer reads it through `file-storage.ts`, which
// asks here first, so the rest of the app gets the document that was in it. A new kind is one more
// entry. What reads a kind is loaded with its first file, since the start page has no other use for it
// (PF-03.1).
import { loadDiagramHtmlReader } from "#lib/features/import-export/diagram-html/load-diagram-html.ts";
import { loadDiagramFromImage } from "#lib/features/import-export/diagram-in-image/load-diagram-from-image.ts";

type TakenOutDiagram = { ok: true; document: ArrayBuffer } | { ok: false; message: string };

type FileWithDiagramKind = {
  /** The extensions by media type, as the browser's open window takes them. */
  accept: Record<string, string[]>;
  /** Takes the document out of the file. It looks at the file's size before it reads a byte. */
  takeOut: (file: File) => Promise<TakenOutDiagram>;
};

const fileWithDiagramKinds: readonly FileWithDiagramKind[] = [
  {
    accept: { "image/png": [".png"], "image/svg+xml": [".svg"] },
    takeOut: async (file) => (await loadDiagramFromImage()).readDiagramFromImageFile(file),
  },
  {
    accept: { "text/html": [".html", ".htm"] },
    takeOut: async (file) => (await loadDiagramHtmlReader()).readDiagramFromHtmlFile(file),
  },
];

const extensionsOf = (kind: FileWithDiagramKind): string[] => Object.values(kind.accept).flat();

/** What the open window is told about these files. */
export const acceptedFilesWithDiagram: Record<string, string[]> = Object.assign(
  {},
  ...fileWithDiagramKinds.map((kind) => kind.accept),
);

/** The extensions of the files that can hold a diagram. */
export const fileWithDiagramExtensions: readonly string[] =
  fileWithDiagramKinds.flatMap(extensionsOf);

/**
 * The document in the file, or null for a file that is none of these by its name (any letter case).
 * Throws the reason when there is no diagram to take out.
 */
export async function takeDiagramOut(file: File): Promise<ArrayBuffer | null> {
  const lowerCaseName = file.name.toLowerCase();
  const kind = fileWithDiagramKinds.find((candidate) =>
    extensionsOf(candidate).some((extension) => lowerCaseName.endsWith(extension)),
  );
  if (kind === undefined) {
    return null;
  }
  const taken = await kind.takeOut(file);
  if (!taken.ok) {
    throw new Error(taken.message);
  }
  return taken.document;
}
