// The chunks a PNG file is made of (PNG specification, 5 Datastream structure): a signature, then
// chunks of a length, a type of four letters, the data and a checksum. For the writer and the reader
// of a picture that holds the diagram (EX-13), and for their tests.

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The length and the type before a chunk's data, and the checksum after it, four bytes each. */
const bytesBeforeData = 8;
const bytesAfterData = 4;

export type PngChunk = {
  type: string;
  /** A view into the file, not a copy. */
  data: Uint8Array<ArrayBuffer>;
  /** The checksum the file says, which `checksumOfChunk` works out. */
  checksum: number;
  /** Where the chunk starts in the file, at its length. */
  start: number;
};

/** Every chunk up to `IEND`. Throws when the bytes are no PNG, or end before `IEND` does. */
export function pngChunks(bytes: Uint8Array<ArrayBuffer>): PngChunk[] {
  return [...walkPngChunks(bytes)];
}

/** Whether the file starts as a PNG does; one that ends inside the signature is a PNG cut short. */
export function startsAsPng(bytes: Uint8Array): boolean {
  const start = bytes.subarray(0, pngSignature.length);
  return start.length > 0 && start.every((byteValue, place) => byteValue === pngSignature[place]);
}

/**
 * The same chunks one at a time, for a file of others: millions of empty chunks fit in one, and a
 * list of them would take many times the memory of the file.
 */
export function* walkPngChunks(bytes: Uint8Array<ArrayBuffer>): Generator<PngChunk, void> {
  if (!pngSignature.every((signatureByte, position) => bytes[position] === signatureByte)) {
    throw new Error("The file is not a PNG");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let start = pngSignature.length;
  for (;;) {
    const dataStart = start + bytesBeforeData;
    if (dataStart + bytesAfterData > bytes.length) {
      throw new Error("The PNG ends before its last chunk");
    }
    const dataEnd = dataStart + view.getUint32(start);
    if (dataEnd + bytesAfterData > bytes.length) {
      throw new Error("The PNG ends inside a chunk");
    }
    const type = String.fromCharCode(...bytes.subarray(start + 4, dataStart));
    yield {
      type,
      data: bytes.subarray(dataStart, dataEnd),
      checksum: view.getUint32(dataEnd),
      start,
    };
    if (type === "IEND") {
      return;
    }
    start = dataEnd + bytesAfterData;
  }
}

/** One chunk's bytes, ready to stand in a file. */
export function pngChunkBytes(
  type: string,
  data: Uint8Array<ArrayBuffer>,
): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(bytesBeforeData + data.length + bytesAfterData);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  bytes.set(new TextEncoder().encode(type), 4);
  bytes.set(data, bytesBeforeData);
  view.setUint32(bytesBeforeData + data.length, checksumOfChunk(type, data));
  return bytes;
}

/** The checksum a chunk of this type and data has to have: a CRC-32 over both. */
export function checksumOfChunk(type: string, data: Uint8Array): number {
  return (updatedCrc(updatedCrc(0xffffffff, new TextEncoder().encode(type)), data) ^ -1) >>> 0;
}

/** For each value of a byte, what it does to the CRC (PNG specification, annex D). */
const crcTable = Uint32Array.from({ length: 256 }, (_, byteValue) => {
  let remainder = byteValue;
  for (let bit = 0; bit < 8; bit++) {
    remainder = remainder & 1 ? 0xedb88320 ^ (remainder >>> 1) : remainder >>> 1;
  }
  return remainder;
});

function updatedCrc(crc: number, bytes: Uint8Array): number {
  let updated = crc;
  for (const byteValue of bytes) {
    updated = crcTable[(updated ^ byteValue) & 0xff]! ^ (updated >>> 8);
  }
  return updated;
}
