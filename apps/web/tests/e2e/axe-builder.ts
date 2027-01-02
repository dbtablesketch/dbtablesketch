// axe for the app's tests, on a page that stands still. A button that was just enabled, and a dialog,
// a menu or a theme that just came, fades in for a moment, and its text has too little contrast for axe
// until then, which on a slow computer is when axe looks.
import PlaywrightAxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { waitUntilNothingFades } from "./still-page";

/** Used as the one of `@axe-core/playwright`; each `analyze` first waits until nothing fades. */
export class AxeBuilder extends PlaywrightAxeBuilder {
  readonly #page: Page;

  constructor({ page }: { page: Page }) {
    super({ page });
    this.#page = page;
  }

  override async analyze(): ReturnType<PlaywrightAxeBuilder["analyze"]> {
    await waitUntilNothingFades(this.#page);
    return super.analyze();
  }
}
