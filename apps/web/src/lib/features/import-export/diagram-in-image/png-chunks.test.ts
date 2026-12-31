// The walk through a PNG's chunks (EX-13.2), on files that a library of others writes.
import { PNG } from "pngjs";
import { describe, expect, test } from "vitest";

import { checksumOfChunk, pngChunkBytes, pngChunks } from "./png-chunks.ts";

/** A small picture with a color in every pixel. */
function smallPng(): Uint8Array<ArrayBuffer> {
  const picture = new PNG({ width: 9, height: 5 });
  picture.data.forEach((_, position) => {
    picture.data[position] = (position * 37) % 256;
  });
  return new Uint8Array(PNG.sync.write(picture));
}

describe("PNG chunks", () => {
  test("EX-13.2 every chunk is found with its data, its place and the checksum it has to have", () => {
    const bytes = smallPng();
    const chunks = pngChunks(bytes);
    expect(chunks[0]).toMatchObject({ type: "IHDR", start: 8 });
    expect(chunks.at(-1)).toMatchObject({ type: "IEND", start: bytes.length - 12 });
    expect(chunks.map(({ type }) => type)).toContain("IDAT");
    for (const { type, data, checksum } of chunks) {
      expect(checksumOfChunk(type, data), type).toBe(checksum);
    }
    const written = chunks.map(({ type, data }) => pngChunkBytes(type, data));
    expect(Buffer.concat([bytes.subarray(0, 8), ...written]).equals(bytes)).toBe(true);
  });

  test("EX-13.2 the checksum is the CRC-32 of the PNG specification", () => {
    // The check value that catalogs of CRCs give for these digits; the type counts as data.
    expect(checksumOfChunk("1234", new TextEncoder().encode("56789"))).toBe(0xcbf43926);
  });

  test("EX-13.2 a file that is no PNG, or was cut at any byte, is refused", () => {
    const bytes = smallPng();
    for (let length = 0; length < bytes.length; length++) {
      expect(() => pngChunks(bytes.slice(0, length)), `${length} bytes`).toThrow();
    }
    expect(() => pngChunks(new TextEncoder().encode("<svg></svg>"))).toThrow("not a PNG");
  });

  test("EX-13.2 a chunk that says it is longer than the file is refused", () => {
    const bytes = smallPng();
    new DataView(bytes.buffer).setUint32(8, 0xffffffff);
    expect(() => pngChunks(bytes)).toThrow("ends inside a chunk");
  });
});
