// The account the keyboard goes to is in view, also where the browser does not scroll to it (SV-10.6).
import { expect, test, type Locator } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { userMenuButton } from "./users-pages";

/** The focus without the browser's own scrolling, which Safari leaves out while the page still scrolls. */
const focusWithoutScrolling = (button: Locator): Promise<void> =>
  button.evaluate((element: HTMLElement) => element.focus({ preventScroll: true }));

test("SV-10.6 the list itself brings the account with the focus into view, and leaves one in view alone", async ({
  page,
}) => {
  await page.goto(`${basePath}/design-preview/users/many`);
  const firstButton = userMenuButton(page, "Bea Member");
  const secondButton = userMenuButton(page, "Cleo Example");
  const scrollPosition = () => page.evaluate(() => window.scrollY);

  await firstButton.focus();
  await expect(secondButton).toBeInViewport({ ratio: 1 });
  const positionBefore = await scrollPosition();
  await focusWithoutScrolling(secondButton);
  await expect(secondButton).toBeFocused();
  expect(await scrollPosition()).toBe(positionBefore);

  await firstButton.focus();
  await page.evaluate(() => window.scrollTo(0, 2000));
  await expect(firstButton).not.toBeInViewport();
  await expect(secondButton).not.toBeInViewport();
  await focusWithoutScrolling(secondButton);
  await expect(secondButton).toBeFocused();
  await expect(secondButton).toBeInViewport({ ratio: 1 });
});
