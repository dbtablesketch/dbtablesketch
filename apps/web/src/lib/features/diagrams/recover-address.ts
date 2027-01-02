// The editor's address that opens work that was never saved (PG-08.11) without asking first, as
// somebody chose it on the start page. In a new tab it does the same.
export const recoverSearchParameter = "recover";

/** `editorAddress`, the diagram's resolved address, asking for its recovery draft. */
export function recoverAddress(editorAddress: string): string {
  return `${editorAddress}?${recoverSearchParameter}=1`;
}
