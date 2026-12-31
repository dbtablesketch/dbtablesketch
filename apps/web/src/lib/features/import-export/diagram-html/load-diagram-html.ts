// The writer of a diagram's HTML file and what takes the diagram out of one are each loaded with the
// first file, so they are not part of the first load; the idle prefetch (app-prefetch.ts) also loads
// them, so they work with the network gone (PG-10.2).
export const loadDiagramHtmlWriter = () => import("./write-diagram-html.ts");
export const loadDiagramHtmlReader = () => import("./read-diagram-html.ts");
