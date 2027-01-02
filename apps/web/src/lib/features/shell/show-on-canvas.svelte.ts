// The docs' "Show on canvas" in the editor (DC-07.3, CO-16.2).
import { followAskedAddress } from "./asked-address.svelte.ts";
import { takeShownOnCanvas, type ShownOnCanvas } from "./show-on-canvas-address.ts";

/** Shows once what the address asks for; `isReady` says that the canvas shows and has the diagram. */
export function followShowOnCanvas(ports: {
  isReady: () => boolean;
  show: (shown: ShownOnCanvas) => void;
}): void {
  followAskedAddress({ ...ports, take: takeShownOnCanvas });
}
