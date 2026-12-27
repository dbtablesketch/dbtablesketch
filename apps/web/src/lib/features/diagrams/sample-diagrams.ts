// The design preview's sample diagrams, at `/d/online-shop` and `/d/blog`, with the loaders of its
// code. They open on an in-memory sample, which is never saved; no page of the app links to them
// (IM-12.5). A build without the preview (vite.config.ts) has no sample, and its bundle has none of
// the preview's code: the imports below are removed with their branches.
export type SampleDiagramSummary = {
  id: string;
  name: string;
  dialect: string;
};

export const sampleDiagrams: SampleDiagramSummary[] = __HAS_DESIGN_PREVIEW__
  ? [
      {
        id: "online-shop",
        name: "Online shop",
        dialect: "PostgreSQL",
      },
      {
        id: "blog",
        name: "Blog",
        dialect: "MySQL",
      },
    ]
  : [];

export function sampleDiagramName(diagramId: string): string | undefined {
  return sampleDiagrams.find((diagram) => diagram.id === diagramId)?.name;
}

/** Loads the design preview's editor; undefined in a build without the preview. */
export const loadPreviewEditor = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-editor.svelte")
  : undefined;

/** Loads what the samples' version pages show (VH-03); undefined in a build without the preview. */
export const loadPreviewVersionPages = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-version-pages.ts")
  : undefined;

/** Loads the documents the samples' docs show (DC-01); undefined in a build without the preview. */
export const loadPreviewDocument = __HAS_DESIGN_PREVIEW__
  ? () => import("#lib/features/design-preview/preview-document.ts")
  : undefined;
