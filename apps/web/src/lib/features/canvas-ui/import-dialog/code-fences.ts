// A text pasted with the code block it stood in, as a chat gives it (AL-01.4).
const fence = "```";

/**
 * The text without the pair of code fences around it; any other text as it is. The opening fence's
 * line stays as an empty one, so the import log's line numbers are those of the pasted text.
 */
export function withoutCodeFences(text: string): string {
  const start = text.trimStart();
  const end = text.trimEnd();
  const openingLineEnd = start.indexOf("\n");
  const isFenced = start.startsWith(fence) && openingLineEnd !== -1 && end.endsWith(`\n${fence}`);
  if (!isFenced) {
    return text;
  }
  const fenceStart = text.length - start.length;
  const closingFenceStart = end.length - fence.length;
  return text.slice(0, fenceStart) + text.slice(fenceStart + openingLineEnd, closingFenceStart);
}
