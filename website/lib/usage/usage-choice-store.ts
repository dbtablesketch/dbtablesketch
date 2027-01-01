// The visitor's answer as the question and the page about it both see it (WS-11.2, WS-11.3), in
// this tab and in the others. Only for the browser.
import {
  keepChoice,
  readChoice,
  type UsageChoice,
  visitorOf,
} from "@dbtablesketch/usage-analytics";

const choiceListeners = new Set<() => void>();

/** Whether the browser did not take the last answer, which is No thanks until the next load. */
let isAnswerLost = false;

/** The answer, or null while there is none. */
export function currentChoice(storageName: string): UsageChoice | null {
  return isAnswerLost ? "declined" : readChoice(visitorOf(window, storageName));
}

/** Keeps the answer and tells everybody who listens. */
export function giveChoice(storageName: string, choice: UsageChoice): void {
  isAnswerLost = !keepChoice(visitorOf(window, storageName), choice);
  for (const listener of choiceListeners) {
    listener();
  }
}

/** Also hears of an answer given in another tab, or in the app before the visitor came back. */
export function subscribeToChoice(listener: () => void): () => void {
  choiceListeners.add(listener);
  window.addEventListener("storage", listener);
  window.addEventListener("pageshow", listener);
  return () => {
    choiceListeners.delete(listener);
    window.removeEventListener("storage", listener);
    window.removeEventListener("pageshow", listener);
  };
}
