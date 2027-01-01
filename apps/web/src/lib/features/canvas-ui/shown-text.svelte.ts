// The text of a field that shows a value of the diagram, which somebody else may change while a
// person types in it (RT-01.8). What is typed stays, with the cursor, and is sent when the field is
// left. A field nobody typed in follows the value, also while it has the focus, so that leaving it
// never puts an older value back.
import type { Id } from "@dbtablesketch/core-protocol";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";

type TextField = HTMLInputElement | HTMLTextAreaElement;

/** What `HeldText` needs of a field, so that its rules are tested without a page. */
export type HeldTextField = Pick<
  TextField,
  "value" | "selectionStart" | "selectionEnd" | "setSelectionRange"
>;

/** Which text a field shows: the diagram's, or the one that is being typed. */
export class HeldText {
  readonly #field: HeldTextField;
  readonly #isFocused: () => boolean;
  /** The text of the diagram that was put into the field last. */
  #shown: string;
  /** The text the diagram has now. */
  #latest: string;

  constructor(field: HeldTextField, text: string, isFocused: () => boolean) {
    this.#field = field;
    this.#isFocused = isFocused;
    this.#shown = text;
    this.#latest = text;
    field.value = text;
  }

  /** Whether the field has something that a person typed and that was not sent yet. */
  get isTyped(): boolean {
    const { value } = this.#field;
    return this.#isFocused() && value !== this.#shown && value !== this.#latest;
  }

  /** The diagram has another text now. */
  follow(text: string): void {
    this.#latest = text;
    if (!this.isTyped) {
      this.showLatest();
    }
  }

  /** The person leaves the field or presses Enter: a text they put back as it was is not theirs. */
  settle(): void {
    if (this.#field.value === this.#shown) {
      this.showLatest();
    }
  }

  /** Shows the diagram's text, with the cursor where it was. */
  showLatest(): void {
    const field = this.#field;
    this.#shown = this.#latest;
    if (field.value === this.#latest) {
      return;
    }
    const { selectionStart, selectionEnd } = field;
    const isAllSelected = selectionStart === 0 && selectionEnd === field.value.length;
    field.value = this.#latest;
    if (this.#isFocused() && selectionStart !== null && selectionEnd !== null) {
      field.setSelectionRange(selectionStart, isAllSelected ? field.value.length : selectionEnd);
    }
  }
}

/** A field that can be asked for what is typed in it. */
export type TypedField = {
  isTyped: () => boolean;
  /** Shows the diagram's text again, so that leaving the field sends nothing. */
  letGo: () => void;
};

const typedFields = new WeakMap<Element, TypedField>();

/** Lets `takeTypedText` ask a field that keeps its text itself, until the field goes. */
export function followTypedField(field: TextField, typedField: TypedField): void {
  typedFields.set(field, typedField);
}

/** Shows a text of the diagram in a field, in place of `value`. */
export function shownText(readText: () => string): Attachment<TextField> {
  return (field) => {
    const isFocused = () => field.ownerDocument.activeElement === field;
    const held = new HeldText(field, untrack(readText), isFocused);
    followTypedField(field, { isTyped: () => held.isTyped, letGo: () => held.showLatest() });
    $effect(() => {
      const text = readText();
      untrack(() => held.follow(text));
    });
    // Before the field's own handlers, which compare what it has with the diagram's text.
    const settle = () => held.settle();
    const settleOnEnter = (event: Event) => {
      if ((event as KeyboardEvent).key === "Enter") {
        held.settle();
      }
    };
    field.addEventListener("blur", settle, true);
    field.addEventListener("change", settle, true);
    field.addEventListener("keydown", settleOnEnter, true);
    return () => {
      field.removeEventListener("blur", settle, true);
      field.removeEventListener("change", settle, true);
      field.removeEventListener("keydown", settleOnEnter, true);
    };
  };
}

/** Whether the element is a part of what shows one of these objects, as its `data-` names say. */
function isPartOf(element: Element, objectIds: ReadonlySet<Id>): boolean {
  for (let part: Element | null = element; part !== null; part = part.parentElement) {
    if (
      part instanceof HTMLElement &&
      Object.values(part.dataset).some((value) => value !== undefined && objectIds.has(value))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Takes what a person is typing about one of these objects out of its field, before the field goes
 * with the object; null when they type nothing there.
 */
export function takeTypedText(objectIds: ReadonlySet<Id>): string | null {
  const field = document.activeElement;
  const typedField = field === null ? undefined : typedFields.get(field);
  if (!field || !typedField?.isTyped() || !isPartOf(field, objectIds)) {
    return null;
  }
  const text = (field as TextField).value;
  typedField.letGo();
  return text;
}

/** Leaves the field that a person types in, which sends its text; any other keeps the focus. */
export function leaveTypedField(): void {
  const field = document.activeElement;
  if (field instanceof HTMLElement && typedFields.get(field)?.isTyped()) {
    field.blur();
  }
}

/**
 * Gives the focus back to a field inside `list` when a new order of the rows takes it away, with the
 * cursor where it was. Called before the page changes.
 */
export async function keepFocusInside(
  list: HTMLElement | null,
  whenChanged: () => Promise<void>,
): Promise<void> {
  const focused = document.activeElement;
  if (!(focused instanceof HTMLElement) || !list?.contains(focused)) {
    return;
  }
  const field = focused instanceof HTMLInputElement ? focused : null;
  const selection = field && ([field.selectionStart, field.selectionEnd] as const);
  await whenChanged();
  if (document.activeElement !== document.body || !focused.isConnected) {
    return;
  }
  focused.focus();
  if (field && selection && selection[0] !== null) {
    field.setSelectionRange(selection[0], selection[1]);
  }
}
