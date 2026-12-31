// The writer of a diagram's HTML file is loaded with the first one, so it is not part of the first
// load; the idle prefetch (app-prefetch.ts) also loads it, so it works with the network gone (PG-10.2).
export const loadDiagramHtmlWriter = () => import("./write-diagram-html.ts");
