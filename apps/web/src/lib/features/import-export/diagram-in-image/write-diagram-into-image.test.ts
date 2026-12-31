// The writer that puts the diagram into a PNG or an SVG (EX-13.2), read back without our reader: the
// PNG by pngjs, and what was compressed by Node's zlib.
import { inflateSync } from "node:zlib";

import { PNG } from "pngjs";
import { describe, expect, test } from "vitest";

import { checksumOfChunk, pngChunks } from "./png-chunks.ts";
import { writeDiagramIntoPng, writeDiagramIntoSvg } from "./write-diagram-into-image.ts";

const documentText = JSON.stringify({ format: "dbtablesketch", name: "Größe, 表 and </svg>" });

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer;

function smallPicture(): PNG {
  const picture = new PNG({ width: 9, height: 5 });
  picture.data.forEach((_, position) => {
    picture.data[position] = (position * 37) % 256;
  });
  return picture;
}

/** Bytes that do not get smaller, so the compressed document is long. */
function mixedBytes(length: number): Uint8Array<ArrayBuffer> {
  let state = 1;
  return Uint8Array.from({ length }, () => {
    state = (state * 48_271) % 2_147_483_647;
    return state & 0xff;
  });
}

describe("the diagram in a PNG", () => {
  test("EX-13.2 one iTXt chunk before the last holds the document, and the pixels are the same", async () => {
    const image = new Blob([new Uint8Array(PNG.sync.write(smallPicture()))], { type: "image/png" });
    const written = await writeDiagramIntoPng(image, bytesOf(documentText));
    expect(written.type).toBe("image/png");
    const bytes = new Uint8Array(await written.arrayBuffer());

    const chunks = pngChunks(bytes);
    expect(chunks.filter(({ type }) => type === "iTXt")).toHaveLength(1);
    const { type, data, checksum } = chunks.at(-2)!;
    expect(type).toBe("iTXt");
    expect(checksum).toBe(checksumOfChunk(type, data));
    const header = "dbtablesketch\0\u0001\0\0\0";
    expect(Buffer.from(data.subarray(0, header.length)).toString("latin1")).toBe(header);
    expect(inflateSync(data.subarray(header.length)).toString("utf8")).toBe(documentText);

    // pngjs checks every checksum as it reads.
    expect(PNG.sync.read(Buffer.from(bytes)).data.equals(smallPicture().data)).toBe(true);
    // Without that chunk the file is the one the browser wrote.
    const others = chunks.filter((chunk) => chunk.type !== "iTXt");
    const before = pngChunks(new Uint8Array(await image.arrayBuffer()));
    expect(others.map((chunk) => [chunk.type, [...chunk.data]])).toEqual(
      before.map((chunk) => [chunk.type, [...chunk.data]]),
    );
  });

  test("EX-13.2 what is no PNG gets no diagram", async () => {
    const image = new Blob(["RIFF"], { type: "image/webp" });
    await expect(writeDiagramIntoPng(image, bytesOf(documentText))).rejects.toThrow("not a PNG");
  });
});

describe("the diagram in an SVG", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><text>&lt;/svg&gt;</text></svg>';
  const elementPattern =
    /<metadata><dbtablesketch:diagram xmlns:dbtablesketch="https:\/\/github\.com\/shibbirweb\/dbtablesketch">([A-Za-z0-9+/]+=*)<\/dbtablesketch:diagram><\/metadata>/g;

  test("EX-13.2 one element in the metadata holds the document, and the rest is as it was", async () => {
    const written = await writeDiagramIntoSvg(svg, bytesOf(documentText));
    const elements = [...written.matchAll(elementPattern)];
    expect(elements).toHaveLength(1);
    expect(inflateSync(Buffer.from(elements[0]![1]!, "base64")).toString("utf8")).toBe(
      documentText,
    );
    expect(written.replace(elementPattern, "")).toBe(svg);
    expect(written.endsWith("</metadata></svg>")).toBe(true);
  });

  test("EX-13.2 a document of several encoded parts comes back byte for byte", async () => {
    // Around the length of one part, where padding would end up in the middle.
    for (const length of [0, 1, 24_575, 24_576, 24_577, 200_000]) {
      const document = mixedBytes(length);
      const written = await writeDiagramIntoSvg(svg, document.buffer);
      const [element] = [...written.matchAll(elementPattern)];
      const unpacked = inflateSync(Buffer.from(element![1]!, "base64"));
      expect(unpacked.equals(document), `${length} bytes`).toBe(true);
    }
  });

  test("EX-13.2 a text without an end of an SVG gets no diagram", async () => {
    await expect(writeDiagramIntoSvg("<svg>", bytesOf(documentText))).rejects.toThrow("no end");
  });
});
