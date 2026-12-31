// The only script and the only style of a diagram's HTML file (EX-14). They are the same in every
// file, with nothing of the diagram in them, so the file's policy allows each by its SHA-256 hash
// (EX-14.6). The hashes stand here because a browser makes none on a page without HTTPS, as a server
// in a home network is. After a change of a text, write-diagram-html.test.ts names the new hash.
import { snapshotHashStart } from "#lib/features/diagram-links/snapshot-link.ts";

import { diagramDataAttribute } from "./diagram-html-format.ts";

/** The attribute of the link that takes the diagram along, when it is short enough for one. */
export const takesDiagramAttribute = "data-takes-diagram";

/** Puts the diagram behind the `#` of the link, which a browser sends to no server (PG-07.1). */
export const pageScript = `
const heldDiagram = document.querySelector("template[${diagramDataAttribute}]");
const openLink = document.querySelector("a[${takesDiagramAttribute}]");
if (openLink !== null) {
  openLink.href += "${snapshotHashStart}" + heldDiagram.content.textContent;
}
`;
export const pageScriptHash = "sha256-a7JA0J56bvjViOc3NkLqdQrbVctDl912qyLMwAgxAlM=";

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
.table-count { margin-top: 0.25rem; }
.table-count, .address, .stays-here { color: #46546b; }
.address, .stays-here { font-size: 0.875rem; }
.address span { overflow-wrap: anywhere; }
a {
  display: inline-block;
  padding: 0.5rem 1rem;
  border-radius: 0.5rem;
  background: #1d4ed8;
  color: #ffffff;
  font-weight: 600;
  text-decoration: none;
}
a:focus-visible { outline: 3px solid #3b82f6; outline-offset: 2px; }
@media (prefers-color-scheme: dark) {
  body { background: #141518; color: #e8e8eb; }
  main { border-color: #3d3e44; background: #242528; }
  .table-count, .address, .stays-here { color: #a2a3aa; }
  a { background: #6ea8ff; color: #0e1420; }
}
`;
export const pageStyleHash = "sha256-bptykLGzJhxsj2oDC7RoDnWJbtmcrYMw0uY0GF5wLuc=";
