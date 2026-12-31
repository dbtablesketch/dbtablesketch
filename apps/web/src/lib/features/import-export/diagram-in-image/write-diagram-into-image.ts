// Puts the diagram into a finished picture of it (EX-13.2), so that the picture can be opened as the
// diagram again. The document is the bytes the JSON export writes, compressed as zlib does. What is
// drawn is not touched: a PNG gets one more chunk, an SVG one element that no browser shows. Only the
// export dialog's own writer calls this, when the person says so (EX-13.3, EX-13.7).
import { deflate } from "#lib/features/docs/pdf/deflate.ts";

import {
  diagramChunkKeyword,
  diagramElementName,
  diagramElementNamespace,
} from "./diagram-in-image-format.ts";
import { pngChunkBytes, pngChunks } from "./png-chunks.ts";

/** The PNG with the document in an `iTXt` chunk, which is before the file's last one. */
export async function writeDiagramIntoPng(image: Blob, document: ArrayBuffer): Promise<Blob> {
  const chunks = pngChunks(new Uint8Array(await image.arrayBuffer()));
  const endStart = chunks.at(-1)!.start;
  const compressed = await deflate(new Uint8Array(document));
  const keyword = new TextEncoder().encode(diagramChunkKeyword);
  // After the keyword: its end, compressed (1) by zlib (0), then no language and no translated
  // keyword, each with its end.
  const chunkData = new Uint8Array(keyword.length + 5 + compressed.length);
  chunkData.set(keyword);
  chunkData.set([0, 1, 0, 0, 0], keyword.length);
  chunkData.set(compressed, keyword.length + 5);
  return new Blob(
    [image.slice(0, endStart), pngChunkBytes("iTXt", chunkData), image.slice(endStart)],
    { type: image.type },
  );
}

/** The SVG with the document as base64 in an element of ours, inside `<metadata>` at its end. */
export async function writeDiagramIntoSvg(svg: string, document: ArrayBuffer): Promise<string> {
  const contentEnd = svg.lastIndexOf("</svg>");
  if (contentEnd === -1) {
    throw new Error("The SVG has no end");
  }
  const encoded = base64Of(await deflate(new Uint8Array(document)));
  const element = `<${diagramElementName} xmlns:dbtablesketch="${diagramElementNamespace}">${encoded}</${diagramElementName}>`;
  return `${svg.slice(0, contentEnd)}<metadata>${element}</metadata>${svg.slice(contentEnd)}`;
}

/** Bytes encoded at a time: a multiple of three, so that only the last part has padding. */
const encodedPartLength = 3 * 8192;

function base64Of(bytes: Uint8Array): string {
  let encoded = "";
  for (let start = 0; start < bytes.length; start += encodedPartLength) {
    encoded += btoa(String.fromCharCode(...bytes.subarray(start, start + encodedPartLength)));
  }
  return encoded;
}
