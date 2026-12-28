// A cheap look at a text before the Markdown parser gets it (DS-10.5). The parser's time grows with
// the square of the marks and of the nesting: 10,000 characters of `*_` or of `1. ` take it about
// half a second. Such a text is no message anybody writes, and it shows as typed.

/** The deepest nesting of quotes and lists that is drawn; what is below shows as typed. */
export const maximumDepth = 12;

/**
 * More work than this for the parser and the text shows as typed. It leaves room for a computer that
 * is several times slower than the one the costs were measured on.
 */
export const maximumWork = 600;

/** What a line costs more for each quote and list it may be inside of. */
const workPerLevel = 0.35;

/** What makes the parser work, and how much each costs beside the others. */
const costs: { pattern: RegExp; work: number }[] = [
  // Every mark. An underscore inside a word (`order_id`) is none, but the parser looks at it too.
  { pattern: /[*`[\]<>&\\]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, work: 1 },
  { pattern: /_/g, work: 0.5 },
  // A line that starts a list item.
  { pattern: /\n[ \t>]*(?:[-+*]|\d{1,9}[.)])[ \t]/g, work: 1 },
  // A link's address or an attribute's value: the parser looks for the end of each.
  { pattern: /\]\(|=[ \t]*["']/g, work: 3 },
  // The end of a link's title is looked for to the end of the text.
  { pattern: /\]\((?:<[^<>\n]{0,200}>|\S{0,200})[ \t\n]+["'(]/g, work: 12 },
  // A comment or an instruction that nothing closes is looked for to the end of the text.
  { pattern: /<[!?]/g, work: 14 },
];

/** A line that opens more quotes and lists than `maximumDepth`. */
const deepLine = new RegExp(
  `^(?:[ \\t]*(?:>|(?:[-+*]|\\d{1,9}[.)])(?=[ \\t]))){${maximumDepth + 1}}`,
  "m",
);

/** The quotes and lists a line opens, with what it is moved in by. */
const listOpening = /^[ \t]*(?:(?:>|[-+*](?=[ \t])|\d{1,9}[.)](?=[ \t]))[ \t]*)+/;

export function isSlowToRead(text: string): boolean {
  if (deepLine.test(text)) {
    return true;
  }
  let work = workOfLines(text);
  for (const cost of costs) {
    work += (text.match(cost.pattern)?.length ?? 0) * cost.work;
  }
  return work > maximumWork;
}

/** On each line the parser goes through every quote and list that is still open. */
function workOfLines(text: string): number {
  const lines = text.split("\n");
  let deepestLevel = 0;
  for (const line of lines) {
    const opening = listOpening.exec(line)?.[0];
    if (opening !== undefined) {
      // Two columns are the least that a list inside another one is moved in by.
      const columnCount = opening.replaceAll("\t", "    ").length;
      deepestLevel = Math.max(deepestLevel, Math.floor(columnCount / 2));
    }
  }
  return lines.length * (1 + deepestLevel * workPerLevel);
}
