// Typed code that an earlier page could not bring to the server (RT-06.2). The recovery draft has it as
// changes of the text it was typed in. Here they are put in the text of now, which others may have
// changed since: what stands in lines that nobody touched goes back to its place, and nothing of
// anybody else's is replaced. The rest is told, so that the person can copy it.
import type { LiveUnsentCode, TextChange } from "@dbtablesketch/core-protocol";

import { changeBetween } from "#lib/features/code-mode/code-text-change.ts";

export type PlacedCode = {
  /** The changes of the text of now, in its order. */
  changes: TextChange[];
  /** The typed lines that have no place in it any more. */
  unplacedTexts: string[];
};

/** How many lines further two texts are looked at for the place where they go on alike. */
const farthestSameLine = 200;

const linesOf = (text: string): string[] => text.split(/(?<=\n)/).filter((line) => line !== "");

function isSameAt(before: string[], from: number, after: string[], to: number): boolean {
  return [0, 1].every((offset) => before[from + offset] === after[to + offset]);
}

/** How many lines from these places on differ before both texts have the same two lines, or end. */
function countDifferingLines(
  before: string[],
  from: number,
  after: string[],
  to: number,
): { removed: number; added: number } {
  const beforeCount = before.length - from;
  const afterCount = after.length - to;
  const farthest = Math.min(farthestSameLine, beforeCount + afterCount);
  for (let distance = 1; distance <= farthest; distance += 1) {
    const mostRemoved = Math.min(distance, beforeCount);
    for (let removed = Math.max(0, distance - afterCount); removed <= mostRemoved; removed += 1) {
      const added = distance - removed;
      if (isSameAt(before, from + removed, after, to + added)) {
        return { removed, added };
      }
    }
  }
  return { removed: beforeCount, added: afterCount };
}

/** What makes `after` of `before`, told apart where the same lines lie between. */
export function changesBetween(before: string, after: string): TextChange[] {
  const linesBefore = linesOf(before);
  const linesAfter = linesOf(after);
  const changes: TextChange[] = [];
  let from = 0;
  let to = 0;
  let position = 0;
  while (from < linesBefore.length || to < linesAfter.length) {
    if (linesBefore[from] === linesAfter[to]) {
      position += linesBefore[from]!.length;
      from += 1;
      to += 1;
      continue;
    }
    const { removed, added } = countDifferingLines(linesBefore, from, linesAfter, to);
    const removedText = linesBefore.slice(from, from + removed).join("");
    const change = changeBetween(removedText, linesAfter.slice(to, to + added).join(""));
    if (change !== null) {
      changes.push({ ...change, from: position + change.from, to: position + change.to });
    }
    position += removedText.length;
    from += removed;
    to += added;
  }
  return changes;
}

const lineStart = (text: string, position: number) => text.lastIndexOf("\n", position - 1) + 1;

function lineEnd(text: string, position: number): number {
  const end = text.indexOf("\n", position);
  return end < 0 ? text.length : end;
}

/** Changes in the same line belong together: half of what was typed there says nothing. */
function groupByLines({ text, changes }: LiveUnsentCode): TextChange[][] {
  const groups: TextChange[][] = [];
  for (const change of changes) {
    const group = groups.at(-1);
    const last = group?.at(-1);
    if (group && last && lineEnd(text, last.to) >= lineStart(text, change.from)) {
      group.push(change);
    } else {
      groups.push([change]);
    }
  }
  return groups;
}

/** The whole lines that the changes made, without those beside new lines. */
function typedLines(text: string, group: TextChange[]): string {
  const first = group[0]!;
  const last = group.at(-1)!;
  const start = lineStart(text, first.from);
  const end = lineEnd(text, last.to);
  const isBehindLine = first.insert.startsWith("\n") && first.from === lineEnd(text, first.from);
  const isBeforeLine = last.insert.endsWith("\n") && last.to === lineStart(text, last.to);
  let typed = "";
  let position = isBehindLine ? first.from : start;
  for (const { from, to, insert } of group) {
    typed += text.slice(position, from) + insert;
    position = to;
  }
  typed += isBeforeLine ? "" : text.slice(position, end);
  return typed.replace(/^\n+|\n+$/g, "");
}

/** Whether both change the same characters, or one changes something inside of the other. */
function meets(typed: TextChange, other: TextChange): boolean {
  // An insert has no characters of its own, so at the edge of the other change it meets nothing.
  return other.from < typed.to && other.to > typed.from;
}

const isSameChange = (one: TextChange, other: TextChange) =>
  one.from === other.from && one.to === other.to && one.insert === other.insert;

/** Everything that was typed, where none of it can go back. */
export function allTypedTexts(kept: LiveUnsentCode): string[] {
  return groupByLines(kept)
    .filter((group) => group.some(({ insert }) => insert.trim() !== ""))
    .map((group) => typedLines(kept.text, group));
}

/** Finds the places of kept code in the text of now. */
export function placeKeptCode(kept: LiveUnsentCode, textNow: string): PlacedCode {
  const others = changesBetween(kept.text, textNow);
  const changes: TextChange[] = [];
  const unplacedTexts: string[] = [];
  for (const group of groupByLines(kept)) {
    // The server had it after all, or somebody made the same change.
    const missing = group.filter((typed) => !others.some((other) => isSameChange(typed, other)));
    if (missing.some((typed) => others.some((other) => meets(typed, other)))) {
      // Where something was only deleted, nothing of the person's is lost.
      if (group.some(({ insert }) => insert.trim() !== "")) {
        unplacedTexts.push(typedLines(kept.text, group));
      }
      continue;
    }
    for (const { from, to, insert } of missing) {
      const shift = others
        .filter((other) => other.to <= from)
        .reduce((sum, other) => sum + other.insert.length - (other.to - other.from), 0);
      changes.push({ from: from + shift, to: to + shift, insert });
    }
  }
  return { changes, unplacedTexts };
}
