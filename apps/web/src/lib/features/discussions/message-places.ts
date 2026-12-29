// Where a reader is in an open discussion while messages come, change and go (RT-03.4).

/** So near to its end a list counts as being there: zoomed pages have parts of pixels. */
const endTolerance = 4;

export const isAtEnd = (list: HTMLElement): boolean =>
  list.scrollHeight - list.scrollTop - list.clientHeight <= endTolerance;

/** Whether the person is changing a message in the list, whose field must not move away. */
export const isWritingIn = (list: HTMLElement): boolean =>
  document.activeElement instanceof HTMLTextAreaElement && list.contains(document.activeElement);

/**
 * Notes where on the screen the messages in view are, and answers how to put them back there: by the
 * one with the focus, else by the first one that is still in the list.
 */
export function noteMessagePlaces(list: HTMLElement): () => void {
  const topOf = (message: Element) => message.getBoundingClientRect().top;
  const listTop = list.getBoundingClientRect().top;
  const places = [...list.querySelectorAll("[data-discussion-message]")]
    .filter((message) => message.getBoundingClientRect().bottom > listTop)
    .map((message) => ({ message, top: topOf(message) }));
  const focused = places.find(({ message }) => message.contains(document.activeElement));
  return () => {
    const kept = [focused, ...places].find((place) => place?.message.isConnected);
    if (kept) {
      list.scrollTop += topOf(kept.message) - kept.top;
    }
  };
}
