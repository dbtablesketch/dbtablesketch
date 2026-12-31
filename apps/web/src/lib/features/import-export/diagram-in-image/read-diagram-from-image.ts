// Takes the diagram out of a PNG or an SVG that holds one (EX-13.5). The file can come from anybody:
// it is told by its content and not by its name, no length in it is believed, and unpacking stops at
// a bound. What comes out is only bytes; whether they are a diagram is for the file format's own
// check and the core.
import { readUpTo } from "#lib/features/diagram-links/read-up-to.ts";
import { diagramInImageMessages } from "#lib/i18n/diagram-in-image-messages.ts";

import { diagramChunkKeyword } from "./diagram-in-image-format.ts";
import { diagramTextInSvg } from "./diagram-text-in-svg.ts";
import { checksumOfChunk, startsAsPng, walkPngChunks } from "./png-chunks.ts";

/** What the diagram in an image may unpack to (EX-13.5). */
export const largestDiagramInImageBytes = 64 * 1024 * 1024;

/**
 * The largest image that is read at all: more than the export dialog can write around a diagram of
 * 64 MiB (D13 of the files-with-the-diagram plan).
 */
export const largestImageFileBytes = 256 * 1024 * 1024;

const messageOfReason = {
  none: diagramInImageMessages.none,
  cut_short: diagramInImageMessages.cutShort,
  wrong_checksum: diagramInImageMessages.wrongChecksum,
  several: diagramInImageMessages.several,
  too_large: diagramInImageMessages.tooLarge,
  file_too_large: diagramInImageMessages.fileTooLarge,
};

export type NoDiagramReason = keyof typeof messageOfReason;

export type DiagramFromImage =
  { ok: true; document: ArrayBuffer } | { ok: false; reason: NoDiagramReason; message: string };

const refused = (reason: NoDiagramReason): DiagramFromImage => ({
  ok: false,
  reason,
  message: messageOfReason[reason],
});

/** The document in the image file, whose size is looked at before a byte of it is read. */
export async function readDiagramFromImageFile(
  file: Pick<File, "size" | "arrayBuffer">,
): Promise<DiagramFromImage> {
  if (file.size > largestImageFileBytes) {
    return refused("file_too_large");
  }
  return readDiagramFromImage(new Uint8Array(await file.arrayBuffer()));
}

/** The document in the image, byte for byte as it was exported, or why there is none to open. */
export async function readDiagramFromImage(
  bytes: Uint8Array<ArrayBuffer>,
  largestBytes: number = largestDiagramInImageBytes,
): Promise<DiagramFromImage> {
  if (startsAsPng(bytes)) {
    return readFromPng(bytes, largestBytes);
  }
  if (startsAsMarkup(bytes)) {
    return readFromSvg(new TextDecoder().decode(bytes), largestBytes);
  }
  return refused("none");
}

async function readFromPng(
  bytes: Uint8Array<ArrayBuffer>,
  largestBytes: number,
): Promise<DiagramFromImage> {
  let diagramData: Uint8Array<ArrayBuffer> | null = null;
  try {
    for (const { type, data, checksum } of walkPngChunks(bytes)) {
      if (checksumOfChunk(type, data) !== checksum) {
        return refused("wrong_checksum");
      }
      if (type === "iTXt" && hasDiagramKeyword(data)) {
        if (diagramData !== null) {
          return refused("several");
        }
        diagramData = data;
      }
    }
  } catch {
    // The file starts as a PNG, so all that the walk can find wrong is its end.
    return refused("cut_short");
  }
  return diagramData === null ? refused("none") : readTextChunk(diagramData, largestBytes);
}

const keywordAndItsEnd = new TextEncoder().encode(`${diagramChunkKeyword}\0`);

const hasDiagramKeyword = (data: Uint8Array) =>
  keywordAndItsEnd.every((byteValue, place) => data[place] === byteValue);

/**
 * The text of an `iTXt` chunk: after the keyword a byte that says whether it is compressed, one for
 * the method, then a language and a translated keyword, each with a zero at its end. Ours is
 * compressed and has neither; a program that saved the image again may have written it otherwise.
 */
async function readTextChunk(
  data: Uint8Array<ArrayBuffer>,
  largestBytes: number,
): Promise<DiagramFromImage> {
  const flagPlace = keywordAndItsEnd.length;
  const compressionFlag = data[flagPlace];
  const compressionMethod = data[flagPlace + 1];
  const languageEnd = data.indexOf(0, flagPlace + 2);
  const translatedKeywordEnd = languageEnd === -1 ? -1 : data.indexOf(0, languageEnd + 1);
  if (translatedKeywordEnd === -1) {
    return refused("wrong_checksum");
  }
  const text = data.subarray(translatedKeywordEnd + 1);
  if (compressionFlag === 0) {
    return text.length > largestBytes
      ? refused("too_large")
      : { ok: true, document: text.slice().buffer };
  }
  return compressionFlag === 1 && compressionMethod === 0
    ? unpack(text, largestBytes)
    : refused("wrong_checksum");
}

async function readFromSvg(svg: string, largestBytes: number): Promise<DiagramFromImage> {
  const found = diagramTextInSvg(svg);
  if (found.encoded === null) {
    return refused(found.reason);
  }
  const compressed = bytesOfBase64(found.encoded);
  return compressed === null ? refused("wrong_checksum") : unpack(compressed, largestBytes);
}

/** An SVG in UTF-8 starts with a tag, after a byte order mark and spaces at most. */
function startsAsMarkup(bytes: Uint8Array): boolean {
  let place = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  while ([0x20, 0x09, 0x0a, 0x0d].includes(bytes[place] ?? 0)) {
    place += 1;
  }
  return bytes[place] === 0x3c;
}

/** Null when the text is not base64. Spaces and line breaks in it, also written as `&#10;`, are fine. */
function bytesOfBase64(text: string): Uint8Array<ArrayBuffer> | null {
  let binaryText: string;
  try {
    // `atob` passes over the spaces and line breaks themselves.
    binaryText = atob(text.replace(/&#(?:9|10|13|x9|x[Aa]|x[Dd]);/g, ""));
  } catch {
    return null;
  }
  const bytes = new Uint8Array(binaryText.length);
  for (let place = 0; place < binaryText.length; place++) {
    bytes[place] = binaryText.charCodeAt(place);
  }
  return bytes;
}

async function unpack(
  compressed: Uint8Array<ArrayBuffer>,
  largestBytes: number,
): Promise<DiagramFromImage> {
  if (compressed.length === 0) {
    return refused("wrong_checksum");
  }
  try {
    const unpacked = new Blob([compressed])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"));
    const document = await readUpTo(unpacked, largestBytes);
    return document === null ? refused("too_large") : { ok: true, document };
  } catch {
    // zlib's data has a checksum of its own, which is wrong too when some of it is missing.
    return refused("wrong_checksum");
  }
}
