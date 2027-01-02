// Take to your AI on both canvases (AI-10): the three ways in, what is taken, and Copy. That nothing
// leaves the page, the keyboard, axe and when its code is loaded are in take-to-ai-preview.spec.ts,
// how it looks in design-parity-take-to-ai.spec.ts.
import { expect, test } from "@playwright/test";

import { clickHeader, groupHeaderPoint, openSample, sides } from "./canvas-behavior-pages";
import { allowClipboard } from "./clipboard-steps";
import {
  copyTaken,
  expectTakenText,
  openTakeToAi,
  questionField,
  readClipboard,
  readTakenText,
  scopeChoice,
  takenCopyStatus,
  takenSize,
  takenTables,
  takenText,
  takeToAiDialog,
} from "./take-to-ai-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const side of sides) {
  test(`AI-10.1 the keys, the Edit menu and the command palette open it (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await openTakeToAi(page);
    await expect(questionField(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(takeToAiDialog(page)).toHaveCount(0);

    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "Edit", exact: true })
      .click();
    const menuItem = page.getByRole("menuitem", { name: /^Take to your AI/ });
    await expect(menuItem).toContainText(/Alt\+K|⌥K/);
    await menuItem.click();
    await expectTakenText(page);
    await page.keyboard.press("Escape");
    await expect(takeToAiDialog(page)).toHaveCount(0);

    await page.keyboard.press("ControlOrMeta+k");
    await page
      .getByRole("combobox", { name: "Search actions, tables and columns" })
      .fill("your ai");
    await page.getByRole("option", { name: /^Take to your AI/ }).click();
    await expectTakenText(page);
  });

  test(`AI-10.1 the keys do nothing in a text field and are in the shortcuts sheet (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await page.keyboard.press("ControlOrMeta+f");
    const search = page.locator("#tables-search");
    await expect(search).toBeFocused();
    await page.keyboard.press("Alt+k");
    // Were it open, it would have the focus by the time the next letter is there.
    await page.keyboard.type("users");
    await expect(search).toHaveValue(/users$/);
    await expect(takeToAiDialog(page)).toHaveCount(0);

    await page.keyboard.press("ControlOrMeta+/");
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(sheet.getByRole("region", { name: "File and help" })).toContainText(
      /Take to your AI\s*(Alt\+K|⌥K)/,
    );
  });

  test(`AI-10.1 it takes the whole diagram, or what is selected, with their size (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await openTakeToAi(page);
    await expect(scopeChoice(page, "Whole diagram")).toBeChecked();
    await expect(scopeChoice(page, "Selection")).toBeDisabled();
    const wholeText = await readTakenText(page);
    expect(takenTables(wholeText)).toHaveLength(17);
    const aboutTokens = (text: string) =>
      `about ${Math.ceil(text.length / 4).toLocaleString("en-US")} tokens`;
    await expect(takenSize(page)).toHaveText(`17 tables, ${aboutTokens(wholeText)}`);
    await page.keyboard.press("Escape");
    await expect(takeToAiDialog(page)).toHaveCount(0);

    await clickHeader(page, "users");
    await clickHeader(page, "orders", ["Shift"]);
    await openTakeToAi(page);
    await expect(scopeChoice(page, "Selection")).toBeChecked();
    const selectedText = await readTakenText(page);
    expect(takenTables(selectedText)).toEqual(["orders", "users"]);
    await expect(takenSize(page)).toHaveText(`2 tables, ${aboutTokens(selectedText)}`);
    await takeToAiDialog(page).getByText("Whole diagram", { exact: true }).click();
    await expect.poll(() => readTakenText(page)).toBe(wholeText);
    await expect(takenSize(page)).toHaveText(`17 tables, ${aboutTokens(wholeText)}`);
  });

  test(`AI-10.1 a selected group brings its tables (${side})`, async ({ page }) => {
    await openSample(page, side);
    const point = await groupHeaderPoint(page, "accounts");
    await page.mouse.click(point.x, point.y);
    await openTakeToAi(page);
    await expect(scopeChoice(page, "Selection")).toBeChecked();
    const text = await readTakenText(page);
    const tables = takenTables(text);
    expect(tables).toContain("users");
    expect(tables.length).toBeLessThan(17);
    expect(text).toContain("- group Accounts: `accounts`");
    await expect(takenSize(page)).toContainText(new RegExp(`^${tables.length} tables?, `));
  });

  test(`AI-10.2 Copy takes exactly the shown text, with the question and the ids (${side})`, async ({
    page,
    context,
  }) => {
    await allowClipboard(context);
    await openSample(page, side);
    await openTakeToAi(page);
    await questionField(page).fill("Which tables do I need\nfor gift cards?");
    await expect(takenText(page)).toContainText("for gift cards?");
    const text = await readTakenText(page);
    expect(text).toMatch(/^This is about the schema of my PostgreSQL database\. /);
    expect(text).toContain("\nMY QUESTION\nWhich tables do I need\nfor gift cards?\n");
    expect(text).toContain("\n## Ids\n");
    expect(text).toContain("\n- column users.email: `users.email`\n");
    await copyTaken(page).click();
    await expect(copyTaken(page)).toHaveText("Copied");
    await expect(takenCopyStatus(page)).toHaveText(
      "The text is copied. Paste it into your AI chat.",
    );
    expect(await readClipboard(page)).toBe(text);

    // The question is still there when it is opened again.
    await page.keyboard.press("Escape");
    await expect(takeToAiDialog(page)).toHaveCount(0);
    await openTakeToAi(page);
    await expect(questionField(page)).toHaveValue("Which tables do I need\nfor gift cards?");
    expect(await readTakenText(page)).toBe(text);
  });
}
