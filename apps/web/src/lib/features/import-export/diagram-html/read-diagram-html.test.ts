// The reader of an HTML file that holds the diagram (EX-14.5), on files the writer makes and on ones
// changed or made here.
import { deflateRawSync } from "node:zlib";

import { afterEach, describe, expect, test, vi } from "vitest";

import { largestSnapshotBytes } from "#lib/features/diagram-links/snapshot-link.ts";

import {
  readDiagramFromHtml,
  readDiagramFromHtmlFile,
  type NoDiagramInHtmlReason,
} from "./read-diagram-html.ts";
import { writeDiagramHtml } from "./write-diagram-html.ts";

const documentText = JSON.stringify({ format: "dbtablesketch", name: "Größe, 表 </template>" });
const encodedDocument = deflateRawSync(documentText).toString("base64url");
const attribute = "data-dbtablesketch-diagram";
const mebibyte = 1024 * 1024;

const messages: Record<NoDiagramInHtmlReason, string> = {
  none: "This file holds no diagram.",
  cut_short:
    "This file is not complete: its end is missing. Download or copy it again, then open it.",
  damaged:
    "This file is damaged, so the diagram in it cannot be read. Download or copy it again, then open it.",
  several: "This file holds more than one diagram, so it is not clear which one to open.",
  too_large: "The diagram in this file is over the limit of 64 MB.",
  file_too_large:
    "This file is over the limit of 96 MB, which no HTML file exported here reaches, so it was not read.",
};

const refusal = (reason: NoDiagramInHtmlReason) => ({
  ok: false,
  reason,
  message: messages[reason],
});

async function writtenPage(text = documentText): Promise<string> {
  const file = await writeDiagramHtml(new TextEncoder().encode(text).buffer, {
    appAddress: "https://example.test/app/",
    name: `<template ${attribute}>`,
    tableCount: 3,
    documentFileName: "shop.dbts.json",
  });
  return file.text();
}

const pageWith = (element: string) => `<!doctype html><html><body>${element}</body></html>`;
const elementWith = (data: string) => `<template ${attribute}>${data}</template>`;

async function documentIn(html: string): Promise<string> {
  const read = await readDiagramFromHtml(html);
  if (!read.ok) {
    throw new Error(read.reason);
  }
  return new TextDecoder().decode(read.document);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("an HTML file that holds a diagram", () => {
  test("EX-14.5 it gives the document byte for byte", async () => {
    expect(await documentIn(await writtenPage())).toBe(documentText);
  });

  test("EX-14.5 a document too large for a link is read too", async () => {
    const text = JSON.stringify({ name: "a".repeat(largestSnapshotBytes) });
    expect((await documentIn(await writtenPage(text))) === text).toBe(true);
  });

  test("EX-14.5 it is read as another program may write it again", async () => {
    const lines = encodedDocument.replaceAll(/.{20}/g, "$&\r\n\t ");
    const elements = {
      "an empty value": `<template ${attribute}="">${encodedDocument}</template>`,
      "single quotes and spaces": `<template\r\n  id='a'  ${attribute} = ''\r\n>${encodedDocument}</template >`,
      "capital letters": `<TEMPLATE ${attribute.toUpperCase()}>${encodedDocument}</TEMPLATE>`,
      "line breaks in the data": elementWith(`\r\n${lines}\r\n`),
      "another template before it": `<template id="a"><b></b></template>${elementWith(encodedDocument)}`,
    };
    for (const [name, element] of Object.entries(elements)) {
      expect(await documentIn(pageWith(element)), name).toBe(documentText);
    }
  });

  test("EX-14.5 another HTML file is refused", async () => {
    const pages = {
      empty: "",
      "a page": pageWith("<h1>Orders</h1>"),
      "a template without the attribute": pageWith(`<template>${encodedDocument}</template>`),
      "another attribute": pageWith(elementWith(encodedDocument).replace("diagram", "diagram-2")),
      "another element": pageWith(`<div ${attribute}>${encodedDocument}</div>`),
      "the document itself": documentText,
    };
    for (const [name, page] of Object.entries(pages)) {
      expect(await readDiagramFromHtml(page), name).toEqual(refusal("none"));
    }
  });

  test("EX-14.5 one cut in the data is refused, and one cut after it is whole", async () => {
    const html = await writtenPage();
    const dataStart = html.indexOf(encodedDocument);
    expect(dataStart).toBeGreaterThan(0);
    const dataEnd = dataStart + encodedDocument.length;
    for (let length = dataStart; length < dataEnd + "</template".length; length++) {
      const read = await readDiagramFromHtml(html.slice(0, length));
      expect(read, `${length} characters`).toEqual(refusal("cut_short"));
    }
    expect(await documentIn(html.slice(0, dataEnd + "</template".length))).toBe(documentText);
  });

  test("EX-14.5 data that is missing or changed is refused", async () => {
    const wrongTexts = [
      "",
      " ",
      encodedDocument.slice(0, 20),
      `${encodedDocument.slice(0, 20)}*${encodedDocument.slice(21)}`,
      `${encodedDocument.slice(0, 20)}é${encodedDocument.slice(21)}`,
      `${encodedDocument.slice(0, 20)}<b></b>${encodedDocument.slice(20)}`,
      "____________",
    ];
    for (const data of wrongTexts) {
      const read = await readDiagramFromHtml(pageWith(elementWith(data)));
      expect(read, data).toEqual(refusal("damaged"));
    }
  });

  test("EX-14.5 two diagrams are refused", async () => {
    const element = elementWith(encodedDocument);
    expect(await readDiagramFromHtml(pageWith(element + element))).toEqual(refusal("several"));
  });
});

describe("the bounds", () => {
  test("EX-14.5 a document as large as the bound is read, and one byte more is not", async () => {
    const html = await writtenPage();
    const size = Buffer.byteLength(documentText);
    expect(await readDiagramFromHtml(html, size)).toMatchObject({ ok: true });
    expect(await readDiagramFromHtml(html, size - 1)).toEqual(refusal("too_large"));
  });

  test("EX-14.5 a small file that unpacks to more than 64 MiB is refused", async () => {
    const packed = deflateRawSync(Buffer.alloc(65 * mebibyte)).toString("base64url");
    expect(packed.length).toBeLessThan(mebibyte);
    expect(await readDiagramFromHtml(pageWith(elementWith(packed)))).toEqual(refusal("too_large"));
  }, 30_000);

  test("EX-14.5 a file over 96 MB is refused before a byte of it is read", async () => {
    const readText = vi.fn();
    const file = { size: 96 * mebibyte + 1, text: readText };
    expect(await readDiagramFromHtmlFile(file)).toEqual(refusal("file_too_large"));
    expect(readText).not.toHaveBeenCalled();
  });

  test("EX-14.5 the bound of the file leaves room for 64 MiB that do not compress", () => {
    // Deflate adds five bytes to every stored block, base64 makes four letters of three bytes, and
    // the page beside the data has at most 20 KB (EX-14.1).
    const blockBytes = 16 * 1024;
    const packedBytes = 64 * mebibyte + 5 * ((64 * mebibyte) / blockBytes + 1);
    expect((packedBytes * 4) / 3 + 20 * 1024).toBeLessThan(96 * mebibyte);
  });
});

test("EX-14.5 what else is in the file is only text", async () => {
  const fetched = vi.fn();
  vi.stubGlobal("fetch", fetched);
  const attack = `<script>globalThis.ran = true;</script><img src="https://example.test/a.png" onerror="globalThis.ran = true">`;
  expect(await documentIn(pageWith(attack + elementWith(encodedDocument)))).toBe(documentText);
  expect(await readDiagramFromHtml(pageWith(attack))).toEqual(refusal("none"));
  expect(fetched).not.toHaveBeenCalled();
  expect(globalThis).not.toHaveProperty("ran");
});

test.each([
  ["starts of our tag", `<template ${attribute} `],
  ["starts of a template with spaces", `<template${" ".repeat(2000)}`],
  ["templates without the attribute", "<template a>"],
  ["spaces", " ".repeat(1000)],
])("EX-14.5 20 MB of %s are answered within a second", async (_, part) => {
  const html = part.repeat(Math.ceil((20 * mebibyte) / part.length));
  const startedAt = performance.now();
  const read = await readDiagramFromHtml(html);
  expect(performance.now() - startedAt).toBeLessThan(1000);
  expect(read).toEqual(refusal("none"));
});
