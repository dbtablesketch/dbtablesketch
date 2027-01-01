// Merging what changed elsewhere without a mouse and with a screen reader (PG-19.3, PG-19.8, PG-19.9): the
// focus, the names of the choices, what is read out, and axe on the real editor's states. The design
// preview's are in merge-dialog-preview.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin } from "../../playwright.config";

import { pasteCode, putCursorBehind, showView } from "./code-mode-pages";
import { renameDiagram } from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  blogAfter,
  blogFileName,
  changeBlogElsewhere,
  commentAndNewColumn,
  dialogButton,
  mergeDialog,
  message,
  oldChoice,
  openLinkedBlog,
  pressSave,
  readBlogFile,
  tabTo,
} from "./merge-pages";
import { saveStatus } from "./saving-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

// Edits stay unsaved until the test saves (PG-17.2).
test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

/** What the editor says to a screen reader after a step (TH-04.3). */
const spokenText = (page: Page) => page.locator("p.sr-only[aria-live=polite]");

/** Both sides have given the blog another name, and the file has two changes more. */
async function changeBothSides(page: Page): Promise<void> {
  await openLinkedBlog(page);
  await pressSave(page);
  await expect(message(page, `Saved to ${blogFileName}`)).toBeVisible();
  await renameDiagram(page, "Company blog");
  await changeBlogElsewhere(page, blogAfter(commentAndNewColumn, { name: "Blog from elsewhere" }));
}

const isFocusInTheDialog = (page: Page) =>
  mergeDialog(page).evaluate((dialog) => dialog.contains(document.activeElement));

test("PG-19.3 by keyboard the focus goes into the question and back, and the merge is read out", async ({
  page,
}) => {
  await changeBothSides(page);
  await saveStatus(page).focus();
  await page.keyboard.press("Enter");
  await expect(mergeDialog(page)).toBeVisible();
  await expect.poll(() => isFocusInTheDialog(page)).toBe(true);
  await expect(mergeDialog(page)).toHaveAccessibleDescription(
    /^blog\.dbts\.json was changed outside this tab\. One change there/,
  );

  // Escape writes nothing and goes back to where Save was pressed.
  await page.keyboard.press("Escape");
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(saveStatus(page)).toBeFocused();

  await page.keyboard.press("Enter");
  const choices = mergeDialog(page).getByRole("group", { name: "Diagram Company blog name" });
  const mine = choices.getByRole("radio", { name: "Mine Company blog" });
  const theirs = choices.getByRole("radio", { name: "Theirs Blog from elsewhere" });
  await expect(mine).toBeChecked();
  await expect.poll(() => isFocusInTheDialog(page)).toBe(true);
  if (!(await mine.evaluate((radio) => radio === document.activeElement))) {
    await tabTo(page, mine);
  }
  await page.keyboard.press("ArrowDown");
  await expect(theirs).toBeChecked();
  await expect(theirs).toBeFocused();
  await tabTo(page, dialogButton(mergeDialog(page), "Merge"));
  await page.keyboard.press("Enter");

  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(saveStatus(page)).toBeFocused();
  await expect(spokenText(page)).toContainText(`Merge changes from ${blogFileName}`);
  const merged = message(page, `Merged 2 changes from ${blogFileName}.`);
  await expect(merged).toBeVisible();
  // The messages are in a live region of their own.
  await expect(page.locator("section[aria-live=polite]").filter({ has: merged })).toHaveCount(1);
  expect((await readBlogFile(page)).name).toBe("Blog from elsewhere");
});

test("PG-19.9 code changed on both sides is said in the dialog and after it, and mine stays", async ({
  page,
}) => {
  await openLinkedBlog(page);
  await showView(page, "Split");
  await putCursorBehind(page, null);
  await pasteCode(page, "\n// From the beginning\n");
  await pressSave(page);
  await expect
    .poll(async () => (await readBlogFile(page)).dbml_text)
    .toContain("// From the beginning");
  const base = await readBlogFile(page);

  await putCursorBehind(page, null);
  await pasteCode(page, "// Mine\n");
  await renameDiagram(page, "Company blog");
  await changeBlogElsewhere(
    page,
    JSON.stringify({ ...base, name: "Their blog", dbml_text: `${base.dbml_text}// Theirs\n` }),
  );
  await pressSave(page);
  await expect(mergeDialog(page)).toContainText(
    "Comments added only in the code of the file are not taken over.",
  );
  await expectNoAxeViolationsInBothThemes(page, "the dialog with code left out");
  await dialogButton(mergeDialog(page), "Merge").click();

  await expect(
    message(page, `Comments added only in the code of ${blogFileName} were not taken over.`),
  ).toBeVisible();
  const saved = await readBlogFile(page);
  expect(saved.name).toBe("Company blog");
  expect(saved.dbml_text).toContain("// Mine");
  expect(saved.dbml_text).not.toContain("// Theirs");
});

test("PG-19.3 the dialog and the message after it have no axe violations", async ({ page }) => {
  await changeBothSides(page);
  await pressSave(page);
  await expect(mergeDialog(page)).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "the merge dialog");
  await dialogButton(mergeDialog(page), "Merge").click();
  const merged = message(page, `Merged 2 changes from ${blogFileName}.`);
  await expect(merged).toBeVisible();
  // A message under the pointer stays while it is checked.
  await merged.hover();
  await expectNoAxeViolationsInBothThemes(page, "the message after a merge");
});

for (const { state, fileText, words } of [
  {
    state: "another diagram",
    fileText: blogAfter(() => undefined, { id: "01a2291d-7571-713d-9fe5-38a9bf9a5100" }),
    words: "The file now holds another diagram",
  },
  {
    state: "a locked diagram",
    fileText: blogAfter((blog) => {
      blog.settings.locked = true;
    }),
    words: "The diagram in the file is locked",
  },
]) {
  test(`PG-19.8 the old choice for ${state} has no axe violations, and Escape gives the focus back`, async ({
    page,
  }) => {
    await openLinkedBlog(page);
    await renameDiagram(page, "Company blog");
    await changeBlogElsewhere(page, fileText);
    await saveStatus(page).focus();
    await page.keyboard.press("Enter");
    await expect(oldChoice(page)).toContainText(words);
    await expectNoAxeViolationsInBothThemes(page, state);
    await page.keyboard.press("Escape");
    await expect(oldChoice(page)).toHaveCount(0);
    await expect(saveStatus(page)).toBeFocused();
  });
}
