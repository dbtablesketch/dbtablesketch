// The place of the guided tour's page (D2 and D4 of the guided-tour plan): a browser's place on a server
// too, so nothing goes live there and the server is asked for none of its diagrams.
import { resolve } from "$app/paths";

import { createDiagramPlace, type DiagramPlace } from "#lib/storage/diagram-place.ts";

export function createTourPlace(): DiagramPlace {
  return {
    ...createDiagramPlace("browser"),
    isKeptNowhere: true,
    diagramPath: () => resolve("/tour"),
    rememberedName: (name) => `tour.${name}`,
  };
}
