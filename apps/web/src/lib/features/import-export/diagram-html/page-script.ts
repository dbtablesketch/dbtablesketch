// The only script and the only style of a diagram's HTML file (EX-14). They are the same in every
// file, with nothing of the diagram in them, so the file's policy allows each by its SHA-256 hash
// (EX-14.6). The hashes stand here because a browser makes none on a page without HTTPS, as a server
// in a home network is. After a change of a text, write-diagram-html.test.ts names the new hash.
import { snapshotHashStart } from "#lib/features/diagram-links/snapshot-link.ts";

import { diagramDataAttribute } from "./diagram-html-format.ts";

/** The attribute of the link that takes the diagram along; its value is then what the link says. */
export const takesDiagramAttribute = "data-takes-diagram";

/** The attribute of the button that saves the diagram; its value is the name of the saved file. */
export const savesDiagramAttribute = "data-saves-diagram-as";

/** The ids of the parts that are hidden until the script knows that they hold. */
export const pagePartIds = {
  opensByItself: "opens-by-itself",
  noNetwork: "no-network",
  save: "save",
  saveFailed: "save-failed",
};

/**
 * Puts the diagram behind the `#` of the link, which a browser sends to no server (PG-07.1), and goes
 * there at once when there is a network (EX-14.2). `replace` leaves the file out of the history; a
 * person who took the link and came back with Back stays here. Save the diagram needs no network.
 */
export const pageScript = `
const diagramData = document.querySelector("template[${diagramDataAttribute}]").content.textContent;
const openLink = document.querySelector("a[${takesDiagramAttribute}]");
const saveButton = document.querySelector("button[${savesDiagramAttribute}]");
const show = (partId) => {
  document.getElementById(partId).hidden = false;
};

const saveDiagram = async () => {
  const packedText = atob(diagramData.replaceAll("-", "+").replaceAll("_", "/"));
  const packed = new Uint8Array(packedText.length);
  for (let index = 0; index < packed.length; index += 1) {
    packed[index] = packedText.charCodeAt(index);
  }
  const unpacked = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const bytes = await new Response(unpacked).arrayBuffer();
  const download = document.createElement("a");
  download.href = URL.createObjectURL(new Blob([bytes], { type: "application/json" }));
  download.download = saveButton.getAttribute("${savesDiagramAttribute}");
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(download.href), 60000);
};
saveButton.addEventListener("click", () => {
  saveDiagram().catch(() => show("${pagePartIds.saveFailed}"));
});
show("${pagePartIds.save}");

if (openLink !== null) {
  openLink.href += "${snapshotHashStart}" + diagramData;
  openLink.textContent = openLink.getAttribute("${takesDiagramAttribute}");
}
const [arrival] = performance.getEntriesByType("navigation");
if (!navigator.onLine) {
  show("${pagePartIds.noNetwork}");
} else if (openLink !== null && arrival?.type !== "back_forward") {
  show("${pagePartIds.opensByItself}");
  location.replace(openLink.href);
}
`;
export const pageScriptHash = "sha256-moziJnV2rnsRWfidGD0zY12fbComRVnPDrwImx74SGg=";

export const pageStyle = `
:root { color-scheme: light dark; }
body {
  margin: 0;
  padding: 3rem 1.25rem;
  background: #f6f8fc;
  color: #0b1324;
  font: 1rem/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", Arial, sans-serif;
}
main {
  max-width: 34rem;
  margin: 0 auto;
  padding: 2rem;
  border: 1px solid #d3deee;
  border-radius: 0.75rem;
  background: #ffffff;
}
h1 { margin: 0; font-size: 1.5rem; line-height: 1.3; overflow-wrap: anywhere; }
p { margin: 1rem 0 0; }
[hidden] { display: none; }
.table-count { margin-top: 0.25rem; }
.table-count, .detail { color: #46546b; }
.detail { font-size: 0.875rem; }
.address span { overflow-wrap: anywhere; }
a, button {
  display: inline-block;
  padding: 0.5rem 1rem;
  border: 1px solid #1d4ed8;
  border-radius: 0.5rem;
  font: inherit;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
a { background: #1d4ed8; color: #ffffff; }
button { background: transparent; color: #1d4ed8; }
a:focus-visible, button:focus-visible { outline: 3px solid #3b82f6; outline-offset: 2px; }
@media (prefers-color-scheme: dark) {
  body { background: #141518; color: #e8e8eb; }
  main { border-color: #3d3e44; background: #242528; }
  .table-count, .detail { color: #a2a3aa; }
  a, button { border-color: #6ea8ff; }
  a { background: #6ea8ff; color: #0e1420; }
  button { color: #6ea8ff; }
}
`;
export const pageStyleHash = "sha256-NO6j81wHMOcR2z2J+qmkOagk7GvEXLuQ5hgQxeID0fE=";
