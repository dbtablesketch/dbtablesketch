// The link that holds a frozen copy of a diagram (PG-07.1): its `.dbts.json` compressed with
// `deflate-raw` and written in base64url. It is behind the `#`, which a browser never sends to a
// server.
import { base64UrlOf } from "./base64.ts";
import { longestLinkLength } from "./longest-link.ts";
import { readUpTo } from "./read-up-to.ts";

/** The import limit (IM-06.2): what a link may unpack to, since a short one can hold gigabytes. */
export const largestSnapshotBytes = 10 * 1024 * 1024;

/** What stands between the app's address and the data. */
export const snapshotHashStart = "#snapshot=";

/** `<app url>/#snapshot=<data>`, or null when it would be too long (PG-07.2). */
export async function snapshotLinkOf(
  document: ArrayBuffer,
  appAddress: string,
): Promise<string | null> {
  const address = new URL(appAddress);
  address.search = "";
  address.hash = "";
  const compressed = await compressedDocument(document);
  const link = `${address.href}${snapshotHashStart}`;
  // Four characters for three bytes; checked first, so no text is made of a large diagram.
  if (link.length + Math.ceil((compressed.length * 4) / 3) > longestLinkLength) {
    return null;
  }
  return link + base64UrlOf(compressed);
}

/** The document as a link holds it, of any length: a diagram's HTML file has it too (EX-14). */
export async function snapshotDataOf(document: ArrayBuffer): Promise<string> {
  return base64UrlOf(await compressedDocument(document));
}

async function compressedDocument(document: ArrayBuffer): Promise<Uint8Array> {
  const compressed = new Blob([document])
    .stream()
    .pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(compressed).arrayBuffer());
}

/**
 * The document in a link's data; null when the data was cut or changed so it cannot be read, or
 * unpacks to more than the limit, where reading stops.
 */
export async function readSnapshotData(
  data: string,
  largestBytes: number = largestSnapshotBytes,
): Promise<ArrayBuffer | null> {
  try {
    const unpacked = new Blob([bytesOfBase64Url(data)])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    return await readUpTo(unpacked, largestBytes);
  } catch {
    return null;
  }
}

/** Throws when the text is not base64url. */
function bytesOfBase64Url(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[\w-]+$/.test(text)) {
    throw new Error("The text is not base64url");
  }
  const binaryText = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binaryText, (character) => character.charCodeAt(0));
}
