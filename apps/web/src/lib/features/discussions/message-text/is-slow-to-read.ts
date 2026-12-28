// A cheap look at a text before the Markdown parser gets it (DS-10.5). The parser's time grows with
// the square of the marks and of the nesting: 10,000 characters of `*_` or of `1. ` take it about
// half a second. Such a text is no message anybody writes, and it shows as typed.

/** The deepest nesting of quotes and lists that is drawn; what is below shows as typed. */
export const maximumDepth = 12;

/** More work than this for the parser and the text shows as typed. */
export const maximumWork = 1000;

/** What makes the parser work, and how much each costs beside the others. */
const costs: { pattern: RegExp; work: number }[] = [
  // Every line break and mark. An underscore inside a word (`order_id`) is no mark.
  { pattern: /[\n*`[\]<>&\\]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, work: 1 },
  // A line that starts a list item.
  { pattern: /\n[ \t>]*(?:[-+*]|\d{1,9}[.)])[ \t]/g, work: 1 },
  // A link's address, title or an attribute's value: the parser looks for the end of each.
  { pattern: /\]\(|=[ \t]*["']/g, work: 3 },
  // A comment or an instruction that nothing closes is looked for to the end of the text.
  { pattern: /<[!?]/g, work: 9 },
];

/** A line that opens more quotes and lists than `maximumDepth`. */
const deepLine = new RegExp(
  `^(?:[ \\t]*(?:>|(?:[-+*]|\\d{1,9}[.)])(?=[ \\t]))){${maximumDepth + 1}}`,
  "m",
);

export function isSlowToRead(text: string): boolean {
  if (deepLine.test(text)) {
    return true;
  }
  let work = 0;
  for (const cost of costs) {
    work += (text.match(cost.pattern)?.length ?? 0) * cost.work;
  }
  return work > maximumWork;
}
