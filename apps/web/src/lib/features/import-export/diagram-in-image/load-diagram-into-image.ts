// What puts the diagram into a picture is loaded with the first export that asks for it, so it is
// not part of the first load; the idle prefetch (app-prefetch.ts) also loads it, so it works with the
// network gone (PG-10.2).
export const loadDiagramIntoImage = () => import("./write-diagram-into-image.ts");
