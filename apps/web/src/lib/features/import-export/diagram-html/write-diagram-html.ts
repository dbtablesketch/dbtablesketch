// Writes a diagram's HTML file (EX-14): one page that says what it is, opens the app with the diagram
// and loads nothing. The document is the bytes the JSON export writes, compressed and in base64url, in
// a `<template>`, which no browser runs or draws. Of the diagram's texts only its name is on the page,
// escaped.
import { escapeXml } from "#lib/features/canvas-ui/image-export/svg-text.ts";
import { longestLinkLength } from "#lib/features/diagram-links/longest-link.ts";
import { snapshotDataOf, snapshotHashStart } from "#lib/features/diagram-links/snapshot-link.ts";
import { diagramHtmlMessages } from "#lib/i18n/diagram-html-messages.ts";

import { diagramDataAttribute } from "./diagram-html-format.ts";
import {
  pageScript,
  pageScriptHash,
  pageStyle,
  pageStyleHash,
  takesDiagramAttribute,
} from "./page-script.ts";

export type DiagramHtmlPage = {
  /** The static app that the file opens (EX-14.3), with a slash at the end. */
  appAddress: string;
  name: string;
  tableCount: number;
};

/** Nothing is loaded, sent or run but the page's own script and style (EX-14.6). */
const contentSecurityPolicy = [
  "default-src 'none'",
  `script-src '${pageScriptHash}'`,
  `style-src '${pageStyleHash}'`,
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

export async function writeDiagramHtml(
  document: ArrayBuffer,
  { appAddress, name, tableCount }: DiagramHtmlPage,
): Promise<Blob> {
  const diagramData = await snapshotDataOf(document);
  const linkLength = appAddress.length + snapshotHashStart.length + diagramData.length;
  const fitsInLink = linkLength <= longestLinkLength;
  const address = escapeXml(appAddress);
  const texts = diagramHtmlMessages;
  const link = fitsInLink
    ? `<a href="${address}" ${takesDiagramAttribute}>${texts.open}</a>`
    : `<a href="${address}">${texts.openApp}</a>`;
  // The policy is first, since it holds only for what comes after it.
  const page = `<!doctype html>
<html lang="en">
<head>
<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeXml(texts.pageTitle(name))}</title>
<style>${pageStyle}</style>
</head>
<body>
<main>
<h1 dir="auto">${escapeXml(name)}</h1>
<p class="table-count">${texts.tableCount(tableCount)}</p>
<p>${texts.whatItIs}</p>${fitsInLink ? "" : `\n<p>${texts.tooLargeForLink}</p>`}
<p>${link}</p>
<p class="address">${texts.address} <span>${address}</span></p>
<p class="stays-here">${texts.staysHere}</p>
</main>
<template ${diagramDataAttribute}>`;
  return new Blob(
    [page, diagramData, `</template>\n<script>${pageScript}</script>\n</body>\n</html>\n`],
    { type: "text/html" },
  );
}
