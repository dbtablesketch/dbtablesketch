// What takes the diagram out of an image is loaded with the first image that is opened, so it is not
// part of the first load; the idle prefetch (app-prefetch.ts) also loads it, so it works with the
// network gone (PG-10.2).
export const loadDiagramFromImage = () => import("./read-diagram-from-image.ts");
