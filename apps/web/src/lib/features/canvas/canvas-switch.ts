// A button of the canvas controls that only some editors have, given to them with its words and icon.
import type { Component } from "svelte";

export type CanvasSwitch = {
  label: string;
  Icon: Component<{ class?: string; "aria-hidden"?: "true" }>;
};
