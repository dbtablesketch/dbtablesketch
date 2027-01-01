// A control that is disabled or removed while a request runs loses the focus to the page (AI-13.8).

/** Whether nothing that can be used has the focus. Who has moved on meanwhile keeps their place. */
export function isFocusLost(): boolean {
  const focused = document.activeElement;
  return focused === null || focused === document.body || focused.matches(":disabled");
}
