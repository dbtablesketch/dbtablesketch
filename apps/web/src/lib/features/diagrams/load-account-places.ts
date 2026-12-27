// The places of an account (DM-06), loaded when the editor first asks for them; only a server has
// accounts. The build's constant is read here itself, so the static build has none of its code.
/** Loads the questions about places; undefined in the static build. */
export const loadAccountPlaces =
  __APP_MODE__ === "server" ? () => import("./account-places.ts") : undefined;

/** Loads the place in Diagram settings with Move to (DM-06.4); undefined in the static build. */
export const loadDiagramPlaceField =
  __APP_MODE__ === "server" ? () => import("./diagram-place-field.svelte") : undefined;
