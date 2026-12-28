// What a field shows while somebody else changes the same value (RT-01.8).
import { expect, test } from "vitest";

import { HeldText, type HeldTextField } from "./shown-text.svelte.ts";

function fieldWith(text: string, { isFocused = true } = {}) {
  const field: HeldTextField & { value: string } = {
    value: "",
    selectionStart: 0,
    selectionEnd: 0,
    setSelectionRange(start, end) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
  };
  const focus = { isFocused };
  const held = new HeldText(field, text, () => focus.isFocused);
  return { field, held, focus };
}

test("RT-01.8 what is typed stays, with the cursor, when the same value changes", () => {
  const { field, held } = fieldWith("email");
  field.value = "email_addr";
  field.setSelectionRange(5, 5);
  held.follow("mail");
  expect(field.value).toBe("email_addr");
  expect([field.selectionStart, field.selectionEnd]).toEqual([5, 5]);
  held.settle();
  expect(field.value).toBe("email_addr");
  expect(held.isTyped).toBe(true);
});

test("RT-01.8 a field that only has the focus follows, so leaving it changes nothing back", () => {
  const { field, held } = fieldWith("email");
  field.setSelectionRange(2, 2);
  held.follow("mail");
  expect(field.value).toBe("mail");
  expect([field.selectionStart, field.selectionEnd]).toEqual([2, 2]);
  expect(held.isTyped).toBe(false);
});

test("a text that was selected whole stays selected whole", () => {
  const { field, held } = fieldWith("email");
  field.setSelectionRange(0, 5);
  held.follow("email_address");
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, 13]);
});

test("a typed text that was put back as it was gives way when the field is left", () => {
  const { field, held } = fieldWith("email");
  field.value = "emails";
  held.follow("mail");
  field.value = "email";
  held.settle();
  expect(field.value).toBe("mail");
});

test("what was typed and sent is the diagram's text, and follows it again", () => {
  const { field, held } = fieldWith("email");
  field.value = "mail";
  held.follow("mail");
  expect(held.isTyped).toBe(false);
  held.follow("post");
  expect(field.value).toBe("post");
});

test("a field without the focus shows the diagram's text", () => {
  const { field, held, focus } = fieldWith("email");
  field.value = "refused name";
  focus.isFocused = false;
  held.follow("mail");
  expect(field.value).toBe("mail");
});
