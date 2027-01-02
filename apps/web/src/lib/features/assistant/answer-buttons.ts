// The two buttons in the text of a message, each drawn once by its component and never on the page: a long
// answer has thousands of them, which are copies without a component of their own (AI-03.4).
import { mount, unmount, type Component } from "svelte";

import type { AnswerButtons } from "./answer-section-drawing.ts";
import CopyCodeButton from "./copy-code-button.svelte";
import TableNameButton from "./table-name-button.svelte";

let buttons: AnswerButtons | null = null;

export function getAnswerButtons(): AnswerButtons {
  buttons ??= {
    copyCode: drawOnce(CopyCodeButton, {}),
    locateTable: drawOnce(TableNameButton, { name: "", tableId: "", onLocateTable: () => {} }),
  };
  return buttons;
}

function drawOnce<Props extends Record<string, unknown>>(
  component: Component<Props>,
  props: Props,
): Element {
  const target = document.createElement("div");
  const mounted = mount(component, { target, props });
  const element = target.firstElementChild!.cloneNode(true) as Element;
  void unmount(mounted);
  removePlaceholders(element);
  return element;
}

/** Takes out the comments and empty texts that a component leaves for itself. */
function removePlaceholders(parent: Node): void {
  for (const child of [...parent.childNodes]) {
    const isEmptyText = child.nodeType === Node.TEXT_NODE && child.textContent === "";
    if (child.nodeType === Node.COMMENT_NODE || isEmptyText) {
      child.remove();
    } else {
      removePlaceholders(child);
    }
  }
}
