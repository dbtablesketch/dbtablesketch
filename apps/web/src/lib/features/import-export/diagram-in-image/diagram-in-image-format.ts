// How a PNG and an SVG hold the diagram (EX-13.2, D33): the names its writer and its reader share.
// Files are out there with them, so they never change, also not with the repository's address.

/** The keyword of the PNG's `iTXt` chunk. */
export const diagramChunkKeyword = "dbtablesketch";

/** The SVG's element in `<metadata>`, of a namespace of our own. */
// eslint-disable-next-line no-restricted-syntax -- A name inside files, not in the browser's storage.
export const diagramElementName = "dbtablesketch:diagram";
export const diagramElementNamespace = "https://github.com/shibbirweb/dbtablesketch";
