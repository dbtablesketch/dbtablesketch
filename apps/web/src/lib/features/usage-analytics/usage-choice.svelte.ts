// The visitor's answer as the question and Preferences both see it (WS-11.2, WS-11.3). The website
// keeps it under the same name, so it may change in another tab, or on the website before Back.
import {
  keepChoice,
  readChoice,
  visitorOf,
  type UsageChoice,
  type Visitor,
} from "@dbtablesketch/usage-analytics";

import { appUsageChoiceName } from "./usage-choice-name.ts";

/** The parts of the window this needs, so tests can bring their own. */
export type UsageChoiceWindow = Parameters<typeof visitorOf>[0] &
  Pick<Window, "addEventListener" | "removeEventListener">;

export class AppUsageChoice {
  /** Counts changes, so that whoever shows the answer reads it again. */
  #changeCount = $state(0);
  /** Whether the browser did not take the last answer, which is No thanks until the next load. */
  #isAnswerLost = $state(false);
  readonly #window: UsageChoiceWindow;
  readonly #visitor: Visitor;

  constructor(choiceWindow: UsageChoiceWindow) {
    this.#window = choiceWindow;
    this.#visitor = visitorOf(choiceWindow, appUsageChoiceName);
  }

  /** The answer as it is kept now, or null while there is none. */
  get current(): UsageChoice | null {
    void this.#changeCount;
    return this.#isAnswerLost ? "declined" : readChoice(this.#visitor);
  }

  get isAnswerLost(): boolean {
    return this.#isAnswerLost;
  }

  /** The browser answers with No thanks by itself. */
  get hasGlobalPrivacyControl(): boolean {
    return this.#visitor.hasGlobalPrivacyControl;
  }

  give(choice: UsageChoice): void {
    this.#isAnswerLost = !keepChoice(this.#visitor, choice);
    this.#changeCount += 1;
  }

  /** Takes over an answer given elsewhere, until the returned function is called. */
  follow(): () => void {
    const readAgain = () => (this.#changeCount += 1);
    this.#window.addEventListener("storage", readAgain);
    this.#window.addEventListener("pageshow", readAgain);
    return () => {
      this.#window.removeEventListener("storage", readAgain);
      this.#window.removeEventListener("pageshow", readAgain);
    };
  }
}
