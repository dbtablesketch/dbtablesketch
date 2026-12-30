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
export const mostNewCharacters = 800;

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

/** The first line of a block of code: at least three marks, and no backtick after backticks. */
const codeBeginning = /^( {0,3})(`{3,}(?=[^`]*$)|~{3,})/;
const itemBeginning = /^(?:[-+*]|\d{1,9}[.)])[ \t]/;

type OpenCode = { start: number; isMovedIn: boolean; ending: RegExp };

export class AnswerSection {
  readonly text: string;
  readonly #isCode: boolean;
  #nodes: MessageNode[] | null = null;

  constructor(text: string, isCode: boolean) {
    this.text = text;
    this.#isCode = isCode;
  }

  /** Read once, when the section is first drawn. */
  get nodes(): MessageNode[] {
    this.#nodes ??= this.#isCode ? [codeNode(this.text)] : readMessageWithoutLinks(this.text);
    return this.#nodes;
  }
}

/** Reads one answer again and again while it grows. Sections that are done are the same objects. */
export class AnswerSectionReader {
  #text = "";
  #doneSections: AnswerSection[] = [];
  /** Where the section begins that is not done, and the first line that was not looked at. */
  #sectionStart = 0;
  #lineStart = 0;
  #isAfterEmptyLine = false;
  /** The block of code that the line is in. */
  #openCode: OpenCode | null = null;

  read(text: string): readonly AnswerSection[] {
    if (!text.startsWith(this.#text)) {
      this.#doneSections = [];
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
    const rest = text.slice(this.#sectionStart);
    return rest === ""
      ? [...this.#doneSections]
      : [...this.#doneSections, new AnswerSection(rest, this.#isOnlyCode(text.length))];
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
    this.#doneSections.push(new AnswerSection(this.#text.slice(this.#sectionStart, end), isCode));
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
