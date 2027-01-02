// How deep a JSON text goes and where it stops being JSON, found without reading it into values: a
// text nested 100,000 levels deep would end some browsers' own reader (AI-10.5), and their messages
// name a place in different ways or not at all.

type Expected = "value" | "value_or_end" | "key" | "key_or_end" | "colon" | "comma_or_end" | "end";

export type JsonLook = {
  deepestLevel: number;
  /** Where the first thing stands that JSON does not have there; null when there is none. */
  faultIndex: number | null;
};

const whiteSpace = /[ \t\r\n]*/y;
const numberOrWord = /-?\d[\d.eE+-]*|true|false|null/y;

/**
 * After the quote that closes the string starting at `start`, or null. A line break in it is what a
 * missing quote leaves.
 */
export function endOfString(text: string, start: number): number | null {
  for (let index = start + 1; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      return index + 1;
    }
    if (character === "\n" || character === "\r") {
      return null;
    }
    if (character === "\\") {
      index += 1;
    }
  }
  return null;
}

export function lookAtJson(text: string): JsonLook {
  const openSigns: ("{" | "[")[] = [];
  let expected: Expected = "value";
  let deepestLevel = 0;
  let index = 0;

  const afterValue = (): Expected => (openSigns.length === 0 ? "end" : "comma_or_end");

  while (true) {
    whiteSpace.lastIndex = index;
    whiteSpace.exec(text);
    index = whiteSpace.lastIndex;
    if (index === text.length && expected === "end") {
      return { deepestLevel, faultIndex: null };
    }
    const fault: JsonLook = { deepestLevel, faultIndex: index };
    const sign = text[index];
    const innermost = openSigns.at(-1);
    const takesValue: boolean = expected === "value" || expected === "value_or_end";
    const takesKey: boolean = expected === "key" || expected === "key_or_end";
    if (sign === '"') {
      const end = endOfString(text, index);
      if (end === null || (!takesValue && !takesKey)) {
        return fault;
      }
      expected = takesKey ? "colon" : afterValue();
      index = end;
      continue;
    }
    if ((sign === "{" || sign === "[") && takesValue) {
      openSigns.push(sign);
      deepestLevel = Math.max(deepestLevel, openSigns.length);
      expected = sign === "{" ? "key_or_end" : "value_or_end";
    } else if (sign === ":" && expected === "colon") {
      expected = "value";
    } else if (sign === "," && expected === "comma_or_end") {
      expected = innermost === "{" ? "key" : "value";
    } else if (
      (sign === "}" && innermost === "{" && ["key_or_end", "comma_or_end"].includes(expected)) ||
      (sign === "]" && innermost === "[" && ["value_or_end", "comma_or_end"].includes(expected))
    ) {
      openSigns.pop();
      expected = afterValue();
    } else {
      numberOrWord.lastIndex = index;
      if (!takesValue || numberOrWord.exec(text) === null) {
        return fault;
      }
      expected = afterValue();
      index = numberOrWord.lastIndex;
      continue;
    }
    index += 1;
  }
}
