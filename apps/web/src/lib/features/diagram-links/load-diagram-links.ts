// Opening a link that holds a schema (PG-04) is loaded when the start page has such a link, so it
// is not part of the first load; the idle prefetch (app-prefetch.ts) also loads it, so links to a
// text open offline (PG-10.2).
export const loadDiagramLinkOpening = () => import("./open-diagram-link.ts");
export const loadLinkProblemDialog = () => import("./link-problem-dialog.svelte");
/** What reads changes pasted into the Import dialog (AL-01.4). */
export const loadPatchAsFile = () => import("./patch-as-file.ts");
/** What makes a document a new diagram: a snapshot link's, or one that was in an image (EX-13.4). */
export const loadDocumentCopy = () => import("./document-copy.ts");
export const loadOpenedLinkLog = () => import("./opened-link-log.svelte");
