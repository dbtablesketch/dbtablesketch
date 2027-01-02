// A chat's answer pasted into Take to your AI (AI-10.4 to AI-10.6), on the design preview and the
// editor: every golden answer opens the review, is applied and undone as one step, and every faulty
// one says what is wrong and changes nothing. How an answer is read is in read-answer.test.ts.
import type { Dialect } from "@dbtablesketch/core-protocol";
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import { isWebKit, pressTab } from "./browser-abilities";
import {
  faultyAnswers,
  goldenAnswers,
  readAnswerText,
  shopFileText,
  type AnswerFixture,
} from "./answer-fixtures";
import { openSample, sides, tableCount, type Side } from "./canvas-behavior-pages";
import {
  applyChanges,
  changeReview,
  closeReview,
  expectReview,
  reviewCounts,
} from "./change-review-pages";
import { allowClipboard } from "./clipboard-steps";
import { readFixture } from "./design-parity-pages";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  expectStep,
  expectTablesInStatusBar,
  importButton,
  importDialog,
  nextButton,
} from "./import-dialog-pages";
import { expectNoAxeViolations } from "./manage-access-pages";
import {
  answerField,
  answerFinding,
  answerReviewTitle,
  answerUndoLabel,
  copyTaken,
  openTakeToAi,
  questionField,
  readTakenText,
  showChanges,
  showChangesOf,
  takeToAiDialog,
} from "./take-to-ai-pages";
import { readWholeBrowserStorage, waitUntilViewIsStored } from "./version-pages";

test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

const shopTableTotal = 17;

async function openShop(page: Page, side: Side, dialect: Dialect = "postgresql"): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSample(page, side, "online-shop", shopFileText(dialect));
}

/** Edit > Undo is there but has nothing to take back. */
async function expectNothingToUndo(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  await expect(page.getByRole("menuitem", { name: /^Undo/ })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);
}

async function closeDialog(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(takeToAiDialog(page)).toHaveCount(0);
}

const tablesAfter = ({ added, removed }: AnswerFixture): number =>
  shopTableTotal + (added?.table ?? 0) - (removed?.table ?? 0);

/** Applies an answer by the review and takes it back with one undo. */
async function applyAndUndo(page: Page, answer: AnswerFixture): Promise<void> {
  await test.step(answer.file, async () => {
    await openTakeToAi(page);
    await showChangesOf(page, readAnswerText(answer.file));
    await expectReview(page, answerReviewTitle);
    await expect(takeToAiDialog(page)).toHaveCount(0);
    await applyChanges(page).click();
    await expect(changeReview(page)).toHaveCount(0);
    await expect(takeToAiDialog(page)).toHaveCount(0);
    await expect(tableCount(page)).toContainText(`${tablesAfter(answer)} tables`);

    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.getByText(`Undone: ${answerUndoLabel}`).first()).toBeAttached();
    await expectTablesInStatusBar(page, shopTableTotal);
    await expectNothingToUndo(page);

    // What was applied is not offered again.
    await openTakeToAi(page);
    await expect(answerField(page)).toHaveValue("");
    await closeDialog(page);
  });
}

const dialects: Dialect[] = ["postgresql", "mysql", "mariadb", "sqlite", "sqlserver"];
for (const dialect of dialects) {
  test(`AI-10.4 AI-07.4 golden answers are applied and undone on ${dialect} (real)`, async ({
    page,
  }) => {
    test.slow();
    await openShop(page, "real", dialect);
    for (const answer of goldenAnswers(dialect)) {
      await applyAndUndo(page, answer);
    }
  });
}

test("AI-10.4 AI-07.4 golden answers are applied and undone (preview)", async ({ page }) => {
  test.slow();
  await openShop(page, "preview");
  for (const answer of goldenAnswers("postgresql")) {
    await applyAndUndo(page, answer);
  }
});

for (const side of sides) {
  test(`AI-10.4 the review counts what an answer in two code blocks does, and Close brings the answer back (${side})`, async ({
    page,
  }) => {
    await openShop(page, side);
    await openTakeToAi(page);
    await questionField(page).fill("Which tables belong together?");
    const answer = readAnswerText("changes/two-patches.md");
    await showChangesOf(page, answer);
    await expectReview(page, answerReviewTitle);
    await expect(reviewCounts(page)).toContainText("2 added, 1 changed, 0 removed");
    await expect
      .poll(() =>
        page.evaluate(() => document.activeElement?.closest("[data-change-review]") !== null),
      )
      .toBe(true);
    await closeReview(page).click();
    await expect(changeReview(page)).toHaveCount(0);
    await expect(takeToAiDialog(page)).toBeVisible();
    await expect(answerField(page)).toHaveValue(answer);
    await expect(answerField(page)).toBeFocused();
    await expect(answerFinding(page)).toHaveText("");
    await expect(questionField(page)).toHaveValue("Which tables belong together?");

    // The same answer opens the review again.
    await showChanges(page).click();
    await expectReview(page, answerReviewTitle);
    await page.keyboard.press("Escape");
    await expect(changeReview(page)).toHaveCount(0);
    await expect(answerField(page)).toBeFocused();
    await closeDialog(page);
    await expectNothingToUndo(page);
    await expectTablesInStatusBar(page, shopTableTotal);
  });

  test(`AI-10.5 AI-10.6 a faulty answer says what is wrong and changes nothing (${side})`, async ({
    page,
  }) => {
    test.slow();
    const findings: Record<string, string> = {
      "faulty/no-patch.md": "No changes were found in this text.",
      "faulty/sql.md": "This answer has SQL in place of changes.",
      "faulty/dbml.md": "This answer has DBML in place of changes.",
      "faulty/broken-json.md": "The changes in this answer are not valid JSON: see line 6.",
      "faulty/later-version.md": "These changes were written for another version of the app.",
      "faulty/object-is-gone.md": "Change 2 cannot be made: Table carts does not exist",
      "faulty/another-diagram.md": "This answer belongs to another diagram.",
    };
    await openShop(page, side);
    const savedState = page.getByTestId("saved-state");
    const savedBefore = (await savedState.innerText()).split(" ")[0];
    // The design preview stores no view.
    if (side === "real") {
      await waitUntilViewIsStored(page, readFixture("online-shop").diagram.id);
    }
    const storageBefore = await readWholeBrowserStorage(page);
    await openTakeToAi(page);
    const textBefore = await readTakenText(page);
    for (const { file } of faultyAnswers) {
      await test.step(file, async () => {
        await showChangesOf(page, readAnswerText(file));
        // The others are the core's own words behind the place of the change.
        await expect(answerFinding(page)).toHaveText(
          findings[file] ?? /^Change [12] cannot be made: ./,
        );
        await expect(answerField(page)).toHaveValue(readAnswerText(file));
        await expect(changeReview(page)).toHaveCount(0);
        // Another text is not what was looked at.
        await answerField(page).fill("Something else");
        await expect(answerFinding(page)).toHaveText("");
      });
    }

    await test.step("nested 100,000 levels deep", async () => {
      // WebKit takes minutes to lay out 200,000 brackets in a text field, also in lines. It gets fewer,
      // still far over the limit, and read-answer.test.ts reads all 100,000 levels.
      const levels = isWebKit(page) ? 1_000 : 100_000;
      const nested = (bracket: string) => `${bracket.repeat(100)}\n`.repeat(levels / 100);
      const patch = `{"version":1,"ops":[${nested("[")}${nested("]")}]}`;
      await showChangesOf(page, `Here:\n\n\`\`\`json\n${patch}\n\`\`\`\n`);
      await expect(answerFinding(page)).toHaveText("The changes are nested too deep.");
    });
    expect(await readTakenText(page)).toBe(textBefore);
    await answerField(page).fill("");
    await closeDialog(page);
    await expectNothingToUndo(page);
    await expectTablesInStatusBar(page, shopTableTotal);
    expect((await savedState.innerText()).split(" ")[0]).toBe(savedBefore);
    expect(await readWholeBrowserStorage(page)).toBe(storageBefore);
  });

  test(`AI-10.5 SQL and DBML are opened in Import, already read (${side})`, async ({ page }) => {
    await openShop(page, side);
    for (const [file, format] of [
      ["faulty/sql.md", "sql"],
      ["faulty/dbml.md", "dbml"],
    ] as const) {
      await openTakeToAi(page);
      await showChangesOf(page, readAnswerText(file));
      await takeToAiDialog(page).getByRole("button", { name: "Open in Import" }).click();
      const dialog = importDialog(page);
      await expectStep(dialog, "Options");
      await expect(takeToAiDialog(page)).toHaveCount(0);
      await expect(dialog.getByRole("combobox", { name: /^Format/ })).toHaveValue(format);
      await nextButton(dialog).click();
      await expectStep(dialog, "Review");
      await importButton(dialog).click();
      await expect(dialog).toHaveCount(0);
      await expectTablesInStatusBar(page, shopTableTotal + 1);
      await page.keyboard.press("ControlOrMeta+z");
      await expectTablesInStatusBar(page, shopTableTotal);
    }
  });

  test(`AI-10.7 an answer is shown by keyboard, and axe finds nothing in what is said of it (${side})`, async ({
    page,
  }) => {
    await openShop(page, side);
    await openTakeToAi(page);
    await expect(showChanges(page)).toBeDisabled();
    await answerField(page).fill(readAnswerText("faulty/sql.md"));
    await pressTab(page);
    await expect(showChanges(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(answerFinding(page)).toHaveText("This answer has SQL in place of changes.");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expectNoAxeViolations(page, `an answer with SQL (${colorScheme})`);
    }
    await answerField(page).fill(readAnswerText("faulty/broken-json.md"));
    await showChanges(page).press("Enter");
    await expect(answerFinding(page)).toContainText("not valid JSON");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expectNoAxeViolations(page, `an answer that is refused (${colorScheme})`);
    }
  });
}

test("AI-10.5 an answer above 10 MB is refused with a message", async ({ page }) => {
  test.slow();
  await openShop(page, "real");
  await openTakeToAi(page);
  await answerField(page).fill("The answer before");
  // Set at once, since typing or pasting so much through the test's connection takes long.
  await answerField(page).evaluate((field: HTMLTextAreaElement) => {
    field.value = `${"A line of words.\n".repeat((10 * 1024 * 1024) / 17 + 1)}`;
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
  await expect(answerFinding(page)).toHaveText("This answer is over the limit of 10 MB.");
  await expect(answerField(page)).toHaveValue("The answer before");
  await expect(changeReview(page)).toHaveCount(0);
});

test("AI-10.3 no request leaves the page while an answer is applied", async ({ page, context }) => {
  await openShop(page, "real");
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true", {
    timeout: 20_000,
  });
  const { origin } = new URL(page.url());
  const sent: string[] = [];
  context.on("request", (request) => {
    const address = request.url();
    // The app's own files are asked for with nothing in the address.
    const isOwnFile =
      request.method() === "GET" &&
      address.startsWith(`${origin}/`) &&
      /\/_app\/[^?#]+$/.test(address);
    if (address.startsWith("http") && !isOwnFile) {
      sent.push(`${request.method()} ${address}`);
    }
  });
  await openTakeToAi(page);
  await showChangesOf(page, readAnswerText("changes/rename.md"));
  await expectReview(page, answerReviewTitle);
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
  expect(sent).toEqual([]);
});

for (const level of ["view-only", "can-comment"]) {
  test(`AI-10.6 with ?show=${level} the text can be copied and there is no part for an answer`, async ({
    page,
    context,
  }) => {
    await allowClipboard(context);
    await page.goto(`${basePath}/d/online-shop?show=${level}`);
    await expectTablesInStatusBar(page, shopTableTotal);
    await openTakeToAi(page);
    await copyTaken(page).click();
    await expect(copyTaken(page)).toHaveText("Copied");
    await expect(questionField(page)).toBeVisible();
    await expect(answerField(page)).toHaveCount(0);
    await expect(showChanges(page)).toHaveCount(0);
  });
}
