// Merging a linked file that changed elsewhere (PG-19) is loaded when it is first needed, the steps and
// the dialog with its words; the idle prefetch (app-prefetch.ts) loads both, so they work offline.
export const loadMergeDialog = () => import("./merge-dialog.svelte");

/** The steps of a merge. The dialog loads with them, so that a question is never asked without it. */
export async function loadFileMerge(): Promise<typeof import("./file-merge.svelte.ts")> {
  const [fileMerge] = await Promise.all([import("./file-merge.svelte.ts"), loadMergeDialog()]);
  return fileMerge;
}
