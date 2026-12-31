// Writes a diagram's HTML file (EX-14): one page that says what it is, opens the app with the diagram
// and loads nothing. The document is the bytes the JSON export writes, compressed and in base64url, in
// a `<template>`, which no browser runs or draws. Of the diagram's texts only its name is on the page,
// escaped. As written, the page promises only what holds without JavaScript; its script shows the rest
// (EX-14.4).
import { escapeXml } from "#lib/features/canvas-ui/image-export/svg-text.ts";
import { longestLinkLength } from "#lib/features/diagram-links/longest-link.ts";
import {
  largestSnapshotBytes,
  snapshotDataOf,
  snapshotHashStart,
} from "#lib/features/diagram-links/snapshot-link.ts";
import { diagramHtmlMessages } from "#lib/i18n/diagram-html-messages.ts";

import { diagramDataAttribute } from "./diagram-html-format.ts";
import {
  pagePartIds,
  pageScript,
  pageScriptHash,
  pageStyle,
  pageStyleHash,
  savesDiagramAttribute,
  takesDiagramAttribute,
} from "./page-script.ts";

export type DiagramHtmlPage = {
  /** The static app that the file opens (EX-14.3), with a slash at the end. */
  appAddress: string;
  name: string;
  tableCount: number;
  /** What Save the diagram calls the `.dbts.json` it gives (EX-14.4). */
  documentFileName: string;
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
  { appAddress, name, tableCount, documentFileName }: DiagramHtmlPage,
): Promise<Blob> {
  const diagramData = await snapshotDataOf(document);
  const linkLength = appAddress.length + snapshotHashStart.length + diagramData.length;
  // The app unpacks no link beyond its bound, however short the link is.
  const fitsInLink = linkLength <= longestLinkLength && document.byteLength <= largestSnapshotBytes;
  const address = escapeXml(appAddress);
  const texts = diagramHtmlMessages;
  const takesDiagram = fitsInLink ? ` ${takesDiagramAttribute}="${texts.open}"` : "";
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
<noscript><p>${texts.noJavaScript}</p></noscript>
<p id="${pagePartIds.opensByItself}" hidden>${texts.opensByItself}</p>
<p id="${pagePartIds.noNetwork}" hidden>${texts.noNetwork}</p>
<p><a href="${address}"${takesDiagram}>${texts.openApp}</a></p>
<div id="${pagePartIds.save}" hidden>
<p><button type="button" ${savesDiagramAttribute}="${escapeXml(documentFileName)}">${texts.save}</button></p>
<p class="detail">${texts.saveDetail}</p>
<p id="${pagePartIds.saveFailed}" role="alert" hidden>${texts.saveFailed}</p>
</div>
<p class="detail address">${texts.address} <span>${address}</span></p>
<p class="detail">${texts.staysHere}</p>
</main>
<template ${diagramDataAttribute}>`;
  return new Blob(
    [page, diagramData, `</template>\n<script>${pageScript}</script>\n</body>\n</html>\n`],
    { type: "text/html" },
  );
}
