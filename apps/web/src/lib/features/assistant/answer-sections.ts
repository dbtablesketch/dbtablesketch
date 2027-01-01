// A long answer in sections (AI-03.4), so that a text of any length is read and drawn a piece at a time:
// what is behind the last section stays as it is while more of the answer comes. A section ends only
// where Markdown begins a new block anyway, and a text below the smallest length is one section, so an
// answer looks as if it was read whole.
import type { MessageNode } from "#lib/features/discussions/message-text/message-nodes.ts";
import { readMessageWithoutLinks } from "#lib/features/discussions/message-text/read-message.ts";

/**
 * From this many characters on a section ends where the next block or item of an outer list begins. A
 * long list is then several, each short enough for the parser (`isSlowToRead`).
 */
export const smallestSection = 2_000;
/** From this many on it ends at the next line that is not moved in. */
const largestSection = 6_000;

/** The most characters of a running answer that are new in one frame. */
export const mostNewCharacters = 500;

/** As much of the text as the next frame shows, when the last one had `drawnText` of it. */
export function textToDrawNext(drawnText: string, text: string): string {
  const end = drawnText.length + mostNewCharacters;
  if (text.length <= end || !text.startsWith(drawnText)) {
    return text;
  }
  // Never between the two halves of one character.
  const isInCharacter = /[\uD800-\uDBFF]/.test(text[end - 1]!);
  return text.slice(0, isInCharacter ? end - 1 : end);
}

/**
 * The same characters without the text they were cut from. The browser keeps a piece of a long text as a
 * place in it, so each section, and all that was read from it, would keep a copy of the whole answer.
 */
const ownCopy = (piece: string): string => ` ${piece}`.slice(1);

/** The first line of a block of code: at least three marks, and no backtick after backticks. */
const codeBeginning = /^( {0,3})(`{3,}(?=[^`]*$)|~{3,})/;
const itemBeginning = /^(?:[-+*]|\d{1,9}[.)])[ \t]/;

type OpenCode = { start: number; isMovedIn: boolean; ending: RegExp };

export class AnswerSection {
  readonly text: string;
  /** Whether nothing more comes in it. */
  readonly isDone: boolean;
  readonly #isCode: boolean;
  #earlierNodes: MessageNode[] | null;
  #nodes: MessageNode[] | null = null;

  /** `earlier` is the same section when it was shorter: what it had already is not drawn again. */
  constructor(
    text: string,
    { isCode, isDone }: { isCode: boolean; isDone: boolean },
    earlier: AnswerSection | null,
  ) {
    this.text = text;
    this.isDone = isDone;
    this.#isCode = isCode;
    // Only its nodes, since a section that held the one before it would keep all of them.
    this.#earlierNodes = earlier === null ? null : earlier.#nodes;
  }

  /** Read when the section is first drawn, and kept until they are forgotten. */
  get nodes(): MessageNode[] {
    if (this.#nodes === null) {
      const nodes = this.#isCode ? [codeNode(this.text)] : readMessageWithoutLinks(this.text);
      this.#nodes = withEarlierNodes(nodes, this.#earlierNodes ?? []);
      this.#earlierNodes = null;
    }
    return this.#nodes;
  }

  /** For a section that is done and drawn: a long answer would keep all it was read as, beside its text. */
  forgetNodes(): void {
    this.#nodes = null;
  }
}

/** The nodes, each as the very object from before where it says the same, which the page then leaves alone. */
function withEarlierNodes(nodes: MessageNode[], earlierNodes: MessageNode[]): MessageNode[] {
  return nodes.map((node, index) => {
    const earlierNode = earlierNodes[index];
    return earlierNode !== undefined && isSameValue(node, earlierNode) ? earlierNode : node;
  });
}

/** Whether two plain values, as the parser makes them, say the same. */
function isSameValue(value: unknown, other: unknown): boolean {
  if (value === other) {
    return true;
  }
  if (typeof value !== "object" || typeof other !== "object" || value === null || other === null) {
    return false;
  }
  const entries = Object.entries(value);
  return (
    entries.length === Object.keys(other).length &&
    entries.every(([key, part]) => isSameValue(part, (other as Record<string, unknown>)[key]))
  );
}

/** Reads one answer again and again while it grows. Sections that are done are the same objects. */
export class AnswerSectionReader {
  #text = "";
  #doneSections: AnswerSection[] = [];
  /** The last section as it was read before, while it is not done. */
  #openSection: AnswerSection | null = null;
  /** Where the section begins that is not done, and the first line that was not looked at. */
  #sectionStart = 0;
  #lineStart = 0;
  #isAfterEmptyLine = false;
  /** The block of code that the line is in. */
  #openCode: OpenCode | null = null;

  read(text: string): readonly AnswerSection[] {
    if (!text.startsWith(this.#text)) {
      this.#doneSections = [];
      this.#openSection = null;
      this.#sectionStart = 0;
      this.#lineStart = 0;
      this.#isAfterEmptyLine = false;
      this.#openCode = null;
    }
    this.#text = text;
    let lineEnd = text.indexOf("\n", this.#lineStart);
    while (lineEnd !== -1) {
      this.#readLine(text.slice(this.#lineStart, lineEnd), lineEnd + 1);
      lineEnd = text.indexOf("\n", this.#lineStart);
    }
    const rest = ownCopy(text.slice(this.#sectionStart));
    if (rest === "") {
      return [...this.#doneSections];
    }
    const isCode = this.#isOnlyCode(text.length);
    this.#openSection = new AnswerSection(rest, { isCode, isDone: false }, this.#openSection);
    return [...this.#doneSections, this.#openSection];
  }

  #readLine(line: string, nextLineStart: number): void {
    if (this.#openCode !== null) {
      this.#readLineOfCode(this.#openCode, line, nextLineStart);
    } else {
      const code = codeBeginning.exec(line);
      const isMovedIn = /^\s/.test(line);
      const length = this.#lineStart - this.#sectionStart;
      const beginsBlock =
        !isMovedIn &&
        line !== "" &&
        (code !== null || this.#isAfterEmptyLine || itemBeginning.test(line));
      if (
        (length >= smallestSection && beginsBlock) ||
        (length >= largestSection && !isMovedIn && line !== "")
      ) {
        this.#endSection(this.#lineStart, false);
      }
      if (code !== null) {
        this.#openCode = { start: this.#lineStart, isMovedIn, ending: endingOfCode(code[2]!) };
      }
    }
    this.#isAfterEmptyLine = line.trim() === "";
    this.#lineStart = nextLineStart;
  }

  #readLineOfCode(code: OpenCode, line: string, nextLineStart: number): void {
    if (
      !code.isMovedIn &&
      code.start > this.#sectionStart &&
      nextLineStart - code.start >= smallestSection
    ) {
      // A long block is a section of its own, which the parser never gets.
      this.#endSection(code.start, false);
    }
    if (code.ending.test(line)) {
      if (this.#isOnlyCode(nextLineStart)) {
        this.#endSection(nextLineStart, true);
      }
      this.#openCode = null;
    }
  }

  /** Whether the open section, up to here, is one long block of code and nothing else. */
  #isOnlyCode(end: number): boolean {
    const code = this.#openCode;
    return (
      code !== null &&
      !code.isMovedIn &&
      code.start === this.#sectionStart &&
      end - code.start >= smallestSection
    );
  }

  #endSection(end: number, isCode: boolean): void {
    const text = ownCopy(this.#text.slice(this.#sectionStart, end));
    this.#doneSections.push(new AnswerSection(text, { isCode, isDone: true }, this.#openSection));
    this.#openSection = null;
    this.#sectionStart = end;
  }
}

/** The last line of a block of code that begins with these marks: as many of them, or more. */
function endingOfCode(marks: string): RegExp {
  return new RegExp(`^ {0,3}\\${marks[0]!}{${marks.length},}\\s*$`);
}

/** The block without its first line and its last one, which is not there yet while it is written. */
function codeNode(text: string): MessageNode {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  const ending = endingOfCode(codeBeginning.exec(lines[0]!)?.[2] ?? "```");
  const isEnded = lines.length > 1 && ending.test(lines.at(-1)!);
  return { type: "codeBlock", text: lines.slice(1, isEnded ? -1 : undefined).join("\n") };
}
