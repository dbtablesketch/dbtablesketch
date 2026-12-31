// The reader of a PNG or an SVG that holds the diagram (EX-13.5), on files made here from good ones,
// and what an SVG of anybody can try (EX-13.6).
import { deflateSync } from "node:zlib";

import { PNG } from "pngjs";
import { afterEach, describe, expect, test, vi } from "vitest";

import { largestDiagramInFileBytes } from "../largest-diagram-in-file.ts";
import { pngChunkBytes, pngChunks } from "./png-chunks.ts";
import { readDiagramFromImage, type NoDiagramReason } from "./read-diagram-from-image.ts";
import { writeDiagramIntoPng, writeDiagramIntoSvg } from "./write-diagram-into-image.ts";

const documentText = JSON.stringify({ format: "dbtablesketch", name: "Größe, 表 and </svg>" });
const plainSvg = '<svg xmlns="http://www.w3.org/2000/svg"><text>orders</text></svg>';
const namespace = "https://github.com/shibbirweb/dbtablesketch";

const messages: Record<NoDiagramReason, string> = {
  none: "This image holds no diagram. Images exported with Include the diagram do.",
  cut_short:
    "This image is not complete: its end is missing. Download or copy it again, then open it.",
  wrong_checksum:
    "This image is damaged: its checksum is wrong, so the diagram in it cannot be read. Download or copy it again, then open it.",
  several: "This image holds more than one diagram, so it is not clear which one to open.",
  too_large: "The diagram in this image is over the limit of 64 MB.",
  file_too_large:
    "This image is over the limit of 256 MB, which no image exported here reaches, so it was not read.",
};

const refusal = (reason: NoDiagramReason) => ({ ok: false, reason, message: messages[reason] });

const bytesOf = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);

function plainPng(): Uint8Array<ArrayBuffer> {
  const picture = new PNG({ width: 9, height: 5 });
  picture.data.forEach((_, place) => {
    picture.data[place] = (place * 37) % 256;
  });
  return new Uint8Array(PNG.sync.write(picture));
}

async function pngWithDiagram(): Promise<Uint8Array<ArrayBuffer>> {
  const image = new Blob([plainPng()], { type: "image/png" });
  const written = await writeDiagramIntoPng(image, bytesOf(documentText).buffer);
  return new Uint8Array(await written.arrayBuffer());
}

const svgWithDiagram = () => writeDiagramIntoSvg(plainSvg, bytesOf(documentText).buffer);

/** The plain PNG with these chunks before its last one, each with a right checksum. */
function pngWith(...chunks: { type: string; data: Uint8Array }[]): Uint8Array<ArrayBuffer> {
  const image = plainPng();
  const endStart = pngChunks(image).at(-1)!.start;
  const added = chunks.map(({ type, data }) => pngChunkBytes(type, new Uint8Array(data)));
  return new Uint8Array(
    Buffer.concat([image.subarray(0, endStart), ...added, image.subarray(endStart)]),
  );
}

const textChunk = (header: string, text: Uint8Array) => ({
  type: "iTXt",
  data: Buffer.concat([Buffer.from(header, "latin1"), text]),
});

const compressedHeader = "dbtablesketch\0\u0001\0\0\0";
const encodedDocument = deflateSync(documentText).toString("base64");

async function documentIn(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const read = await readDiagramFromImage(bytes);
  if (!read.ok) {
    throw new Error(read.reason);
  }
  return new TextDecoder().decode(read.document);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a PNG", () => {
  test("EX-13.5 a whole one gives the document byte for byte", async () => {
    expect(await documentIn(await pngWithDiagram())).toBe(documentText);
  });

  test("EX-13.5 without a diagram it is refused, whatever text of others it has", async () => {
    expect(await readDiagramFromImage(plainPng())).toEqual(refusal("none"));
    const ofOthers = pngWith(
      textChunk("Comment\0\u0001\0\0\0", Buffer.from("not compressed at all")),
      textChunk("dbtablesketch2\0\0\0\0\0", Buffer.from(documentText)),
      textChunk("dbtablesketch", Buffer.alloc(0)),
      { type: "tEXt", data: Buffer.from("dbtablesketch\0text") },
    );
    expect(await readDiagramFromImage(ofOthers)).toEqual(refusal("none"));
  });

  test("EX-13.5 a chunk of another program beside ours is passed over", async () => {
    const both = pngWith(
      textChunk("Comment\0\u0001\0\0\0", Buffer.from("not compressed at all")),
      textChunk(compressedHeader, deflateSync(documentText)),
    );
    expect(await documentIn(both)).toBe(documentText);
  });

  test("EX-13.5 our chunk is read as another program may write it again", async () => {
    const text = Buffer.from(documentText);
    const notCompressed = pngWith(textChunk("dbtablesketch\0\0\0\0\0", text));
    expect(await documentIn(notCompressed)).toBe(documentText);
    const withLanguage = textChunk("dbtablesketch\0\u0001\0en\0diagram\0", deflateSync(text));
    expect(await documentIn(pngWith(withLanguage))).toBe(documentText);
  });

  test("EX-13.5 one cut at any byte is refused", async () => {
    const bytes = await pngWithDiagram();
    for (let length = 1; length < bytes.length; length++) {
      const read = await readDiagramFromImage(bytes.slice(0, length));
      expect(read, `${length} bytes`).toEqual(refusal("cut_short"));
    }
  });

  test("EX-13.5 a chunk that says it has 4 GB is refused", async () => {
    const bytes = await pngWithDiagram();
    new DataView(bytes.buffer).setUint32(pngChunks(bytes).at(-2)!.start, 0xffffffff);
    expect(await readDiagramFromImage(bytes)).toEqual(refusal("cut_short"));
  });

  test("EX-13.5 a wrong checksum is refused, in our chunk and in any other", async () => {
    const good = await pngWithDiagram();
    for (const { type, start, data } of pngChunks(good)) {
      const bytes = good.slice();
      const lastByteOfChecksum = start + 8 + data.length + 3;
      bytes[lastByteOfChecksum]! ^= 1;
      expect(await readDiagramFromImage(bytes), type).toEqual(refusal("wrong_checksum"));
    }
  });

  test("EX-13.5 our chunk with a right checksum and wrong data is refused", async () => {
    const compressed = deflateSync(documentText);
    const wrongChunks = [
      textChunk(compressedHeader, compressed.subarray(0, -6)),
      textChunk(compressedHeader, Buffer.from(documentText)),
      textChunk(compressedHeader, Buffer.alloc(0)),
      textChunk("dbtablesketch\0\u0001\u0001\0\0", compressed),
      textChunk("dbtablesketch\0\u0002\0\0\0", compressed),
      textChunk("dbtablesketch\0", Buffer.alloc(0)),
      textChunk("dbtablesketch\0\u0001\0en", Buffer.alloc(0)),
    ];
    for (const [place, chunk] of wrongChunks.entries()) {
      const read = await readDiagramFromImage(pngWith(chunk));
      expect(read, `chunk ${place}`).toEqual(refusal("wrong_checksum"));
    }
  });

  test("EX-13.5 two diagrams are refused", async () => {
    const chunk = textChunk(compressedHeader, deflateSync(documentText));
    expect(await readDiagramFromImage(pngWith(chunk, chunk))).toEqual(refusal("several"));
  });
});

describe("the bound for what is unpacked", () => {
  test("EX-13.5 unpacking stops at 64 MiB", async () => {
    let unpackedBytes = 0;
    const BrowsersStream = DecompressionStream;
    // The browser's own stream, with every byte that leaves it counted.
    class CountingStream {
      readonly writable: WritableStream;
      readonly readable: ReadableStream<Uint8Array>;
      constructor(format: CompressionFormat) {
        const { writable, readable } = new BrowsersStream(format);
        this.writable = writable;
        this.readable = readable.pipeThrough(
          new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, controller) {
              unpackedBytes += chunk.byteLength;
              controller.enqueue(chunk);
            },
          }),
        );
      }
    }
    vi.stubGlobal("DecompressionStream", CountingStream);

    const mebibyte = 1024 * 1024;
    const file = pngWith(textChunk(compressedHeader, deflateSync(Buffer.alloc(96 * mebibyte))));
    expect(file.length).toBeLessThan(mebibyte);
    expect(largestDiagramInFileBytes).toBe(64 * mebibyte);
    expect(await readDiagramFromImage(file)).toEqual(refusal("too_large"));
    expect(unpackedBytes).toBeGreaterThan(64 * mebibyte);
    expect(unpackedBytes).toBeLessThan(66 * mebibyte);
  }, 30_000);

  test("EX-13.5 a document as large as the bound is read, and one byte more is not", async () => {
    const size = Buffer.byteLength(documentText);
    const files = {
      png: await pngWithDiagram(),
      svg: bytesOf(await svgWithDiagram()),
      "png, not compressed": pngWith(
        textChunk("dbtablesketch\0\0\0\0\0", Buffer.from(documentText)),
      ),
    };
    for (const [name, file] of Object.entries(files)) {
      expect(await readDiagramFromImage(file, size), name).toMatchObject({ ok: true });
      expect(await readDiagramFromImage(file, size - 1), name).toEqual(refusal("too_large"));
    }
  });
});

describe("an SVG", () => {
  test("EX-13.5 a whole one gives the document byte for byte", async () => {
    const svg = await svgWithDiagram();
    expect(await documentIn(bytesOf(svg))).toBe(documentText);
    const withStart = `\uFEFF<?xml version="1.0"?>\n<!-- <svg> -->\n${svg}\n`;
    expect(await documentIn(bytesOf(withStart))).toBe(documentText);
  });

  test("EX-13.5 our element is read as another program may write it again", async () => {
    const lines = encodedDocument.replaceAll(/.{20}/g, "$&\n  ");
    const elements = {
      "single quotes and spaces": `<dbtablesketch:diagram\n  xmlns:dbtablesketch = '${namespace}'\n>${encodedDocument}</dbtablesketch:diagram >`,
      "another prefix": `<ns0:diagram xmlns:ns0="${namespace}">${encodedDocument}</ns0:diagram>`,
      "no prefix": `<diagram id="a>b" xmlns="${namespace}">${encodedDocument}</diagram>`,
      "line breaks": `<ns0:diagram xmlns:ns0="${namespace}">\n${lines}\r\n</ns0:diagram>`,
      "line breaks as references": `<ns0:diagram xmlns:ns0="${namespace}">${lines.replaceAll("\n", "&#10;")}&#xD;</ns0:diagram>`,
      CDATA: `<ns0:diagram xmlns:ns0="${namespace}"><!-- a --><![CDATA[${encodedDocument}]]></ns0:diagram>`,
    };
    for (const [name, element] of Object.entries(elements)) {
      const svg = plainSvg.replace("</svg>", `<metadata>${element}</metadata></svg>`);
      expect(await documentIn(bytesOf(svg)), name).toBe(documentText);
    }
    const declaredAtTheTop = `<s:svg xmlns:s="http://www.w3.org/2000/svg" xmlns:d="${namespace}"><s:metadata><d:diagram>${encodedDocument}</d:diagram></s:metadata></s:svg>`;
    expect(await documentIn(bytesOf(declaredAtTheTop))).toBe(documentText);
  });

  test("EX-13.5 without a diagram it is refused", async () => {
    const element = `<dbtablesketch:diagram xmlns:dbtablesketch="${namespace}">${encodedDocument}</dbtablesketch:diagram>`;
    const texts = {
      plain: plainSvg,
      "closed at once": "<svg/>",
      "only in a comment": plainSvg.replace("</svg>", `<!-- ${element} --></svg>`),
      "only in CDATA": plainSvg.replace("</svg>", `<style><![CDATA[${element}]]></style></svg>`),
      "another namespace": plainSvg.replace(
        "</svg>",
        `${element.replace(namespace, `${namespace}/2`)}</svg>`,
      ),
      "another element": plainSvg.replace(
        "</svg>",
        `${element.replaceAll("diagram", "table")}</svg>`,
      ),
      "an HTML page": `<!DOCTYPE html><html><body>${element}</body></html>`,
    };
    for (const [name, text] of Object.entries(texts)) {
      expect(await readDiagramFromImage(bytesOf(text)), name).toEqual(refusal("none"));
    }
  });

  test("EX-13.5 one cut at any byte is refused", async () => {
    const bytes = bytesOf(await svgWithDiagram());
    for (let length = 1; length < bytes.length; length++) {
      const read = await readDiagramFromImage(bytes.slice(0, length));
      expect(read, `${length} bytes`).toEqual(refusal("cut_short"));
    }
  });

  test("EX-13.5 a changed text is refused by the checksum in it", async () => {
    const wrongSum = deflateSync(documentText);
    wrongSum[wrongSum.length - 1]! ^= 1;
    const texts = [
      wrongSum.toString("base64"),
      encodedDocument.slice(0, 40),
      `${encodedDocument.slice(0, 40)}*${encodedDocument.slice(40)}`,
      `${encodedDocument.slice(0, 40)}<b/>${encodedDocument.slice(41)}`,
      "&document;",
      "",
    ];
    for (const text of texts) {
      const svg = (await svgWithDiagram()).replace(encodedDocument, text);
      expect(await readDiagramFromImage(bytesOf(svg)), text).toEqual(refusal("wrong_checksum"));
    }
  });

  test("EX-13.5 two diagrams are refused, also in two places", async () => {
    const svg = await svgWithDiagram();
    const twice = await writeDiagramIntoSvg(svg, bytesOf(documentText).buffer);
    expect(await readDiagramFromImage(bytesOf(twice))).toEqual(refusal("several"));
    const otherPrefix = `<metadata><d:diagram xmlns:d="${namespace}"/></metadata><text>`;
    const beside = svg.replace("<text>", otherPrefix);
    expect(await readDiagramFromImage(bytesOf(beside))).toEqual(refusal("several"));
  });

  test("EX-13.6 scripts, outside images and entities that grow are only text", async () => {
    const entities = Array.from(
      { length: 12 },
      (_, level) => `<!ENTITY grow${level + 1} "${`&grow${level};`.repeat(10)}">`,
    ).join("\n");
    const documentType = `<!DOCTYPE svg [\n<!-- it's > ] -->\n<!ENTITY grow0 '<svg>">'>\n${entities}\n]>`;
    const attack = `<svg xmlns="http://www.w3.org/2000/svg" onload="globalThis.ran = true"><script>globalThis.ran = true;</script><image href="https://example.test/a.png"/><text>&grow12;</text></svg>`;
    const written = await writeDiagramIntoSvg(documentType + attack, bytesOf(documentText).buffer);
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    expect(await documentIn(bytesOf(written))).toBe(documentText);
    expect(await readDiagramFromImage(bytesOf(documentType + attack))).toEqual(refusal("none"));
    expect(fetched).not.toHaveBeenCalled();
    expect(globalThis).not.toHaveProperty("ran");
  });

  test.each([
    ["starts of our element", "<dbtablesketch:diagram "],
    ["our namespace", `<a xmlns:b="${namespace}"/>`],
    ["elements that stay open", "<a>"],
    ["nearly our name", "<dbtablesketch:diagram>"],
    ["starts of a comment", "<!--"],
    ["starts of a document type", "<!["],
    ["quotes", `<a b='"`],
    ["spaces", `<a ${" ".repeat(1000)}`],
  ])("EX-13.6 20 MB of %s are answered within a second", async (_, part) => {
    const text = part.repeat(Math.ceil((20 * 1024 * 1024) / part.length));
    const bytes = bytesOf(`<svg xmlns="http://www.w3.org/2000/svg">${text}`);
    const startedAt = performance.now();
    const read = await readDiagramFromImage(bytes);
    expect(performance.now() - startedAt).toBeLessThan(1000);
    expect(read).toEqual(refusal("cut_short"));
  });
});

test("EX-13.5 a file that is neither a PNG nor an SVG holds no diagram", async () => {
  for (const text of ["", " ", "RIFF\0\0\0\0WEBP", documentText, "\uFEFF"]) {
    expect(await readDiagramFromImage(bytesOf(text)), text).toEqual(refusal("none"));
  }
});
