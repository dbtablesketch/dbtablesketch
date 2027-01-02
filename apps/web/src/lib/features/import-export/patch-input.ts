// Tells changes (`{ "ops": [...] }`, the patch a chat answers with, AL-01.4) from the formats the
// core reads. The core detects none of it, and only this look at the input is in the editor's code.
import type { InputFormat } from "@dbtablesketch/core-protocol";

/** How much of the input is looked at for our own format, as the core does. */
const detectionBytes = 2048;
const byteOrderMark = [0xef, 0xbb, 0xbf];
const openingBrace = 0x7b;
const whitespaceBytes = [0x20, 0x09, 0x0a, 0x0d];

/**
 * The input as text when it is changes, else null: a JSON object that is no diagram file and has
 * `ops`. One the person reads as another format is none. A large SQL file is not decoded for it.
 */
export function patchTextOf(bytes: ArrayBuffer, format?: InputFormat): string | null {
  if (format !== undefined && format !== "dbtablesketch") {
    return null;
  }
  const input = new Uint8Array(bytes);
  const hasMark = byteOrderMark.every((markByte, index) => input[index] === markByte);
  let start = hasMark ? byteOrderMark.length : 0;
  while (whitespaceBytes.includes(input[start] ?? openingBrace)) {
    start += 1;
  }
  if (input[start] !== openingBrace) {
    return null;
  }
  const beginning = new TextDecoder().decode(input.subarray(start, start + detectionBytes));
  if (/"format"\s*:\s*"dbtablesketch"/.test(beginning)) {
    return null;
  }
  const text = new TextDecoder().decode(input);
  return text.includes('"ops"') ? text : null;
}
