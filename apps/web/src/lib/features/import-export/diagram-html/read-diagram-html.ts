// Takes the diagram out of an HTML file that holds one (EX-14.5). The file can come from anybody: it is
// only text here, of which the data between two marks is looked at, and nothing in it is drawn, run or
// fetched. Another program may have saved it again, so the tag may have other quotes and spaces, and
// the data line breaks. What comes out is only bytes; whether they are a diagram is for the file
// format's own check and the core.
import { bytesOfBase64Url } from "#lib/features/diagram-links/base64.ts";
import { readUpTo } from "#lib/features/diagram-links/read-up-to.ts";
import { diagramInHtmlMessages } from "#lib/i18n/diagram-in-html-messages.ts";

import { largestDiagramInFileBytes } from "../largest-diagram-in-file.ts";
import { diagramDataAttribute } from "./diagram-html-format.ts";

/**
 * The largest HTML file that is read at all: more than the export dialog can write around a diagram of
 * 64 MiB (D22 of the files-with-the-diagram plan).
 */
export const largestHtmlFileBytes = 96 * 1024 * 1024;

const messageOfReason = {
  none: diagramInHtmlMessages.none,
  cut_short: diagramInHtmlMessages.cutShort,
  damaged: diagramInHtmlMessages.damaged,
  several: diagramInHtmlMessages.several,
  too_large: diagramInHtmlMessages.tooLarge,
  file_too_large: diagramInHtmlMessages.fileTooLarge,
};

export type NoDiagramInHtmlReason = keyof typeof messageOfReason;

export type DiagramFromHtml =
  | { ok: true; document: ArrayBuffer }
  | { ok: false; reason: NoDiagramInHtmlReason; message: string };

const refused = (reason: NoDiagramInHtmlReason): DiagramFromHtml => ({
  ok: false,
  reason,
  message: messageOfReason[reason],
});

/** The document in the HTML file, whose size is looked at before a byte of it is read. */
export async function readDiagramFromHtmlFile(
  file: Pick<File, "size" | "text">,
): Promise<DiagramFromHtml> {
  if (file.size > largestHtmlFileBytes) {
    return refused("file_too_large");
  }
  return readDiagramFromHtml(await file.text());
}

/** The document in the page, byte for byte as it was exported, or why there is none to open. */
export async function readDiagramFromHtml(
  html: string,
  largestBytes: number = largestDiagramInFileBytes,
): Promise<DiagramFromHtml> {
  const dataStart = endOfDiagramTag(html, 0);
  if (dataStart === null) {
    return refused("none");
  }
  const dataEnd = html.indexOf("<", dataStart);
  if (dataEnd === -1 || html.length < dataEnd + endTag.length) {
    return refused("cut_short");
  }
  if (html.slice(dataEnd, dataEnd + endTag.length).toLowerCase() !== endTag) {
    return refused("damaged");
  }
  if (endOfDiagramTag(html, dataEnd) !== null) {
    return refused("several");
  }
  return unpack(html.slice(dataStart, dataEnd), largestBytes);
}

const endTag = "</template";

/**
 * The start of a `<template>` tag up to our attribute. What may stand between them ends at the next tag
 * and at a length that no tag of ours has, so a file made of such starts is still walked once.
 */
const startOfDiagramTag = new RegExp(
  `<template\\s(?:[^<>]{0,1000}\\s)?${diagramDataAttribute}(?=[\\s=/>])`,
  "gi",
);

/** Where the text of the next element that holds a diagram starts, or null when there is none. */
function endOfDiagramTag(html: string, from: number): number | null {
  startOfDiagramTag.lastIndex = from;
  if (!startOfDiagramTag.test(html)) {
    return null;
  }
  const tagEnd = html.indexOf(">", startOfDiagramTag.lastIndex);
  return tagEnd === -1 ? null : tagEnd + 1;
}

/** `deflate-raw` has no checksum: data that still unpacks after a change is refused as no document. */
async function unpack(diagramData: string, largestBytes: number): Promise<DiagramFromHtml> {
  try {
    const unpacked = new Blob([bytesOfBase64Url(diagramData)])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    const document = await readUpTo(unpacked, largestBytes);
    return document === null ? refused("too_large") : { ok: true, document };
  } catch {
    return refused("damaged");
  }
}
