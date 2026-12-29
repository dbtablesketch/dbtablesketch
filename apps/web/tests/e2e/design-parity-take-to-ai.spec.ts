// Take to your AI in the editor against the design preview's, pixel for pixel in light and dark
// (AI-10.1, AI-10.5): the dialog on the whole diagram, with a question on two selected tables, and
// with an answer in SQL.
import { expect, test } from "@playwright/test";

import { readAnswerText } from "./answer-fixtures";
import { clickHeader, openSample } from "./canvas-behavior-pages";
import {
  compareElements,
  expectNoDifferences,
  parityPageOptions,
  readFixture,
  themes,
  type Comparison,
} from "./design-parity-pages";
import {
  answerFinding,
  openTakeToAi,
  questionField,
  showChangesOf,
  takeToAiDialog,
} from "./take-to-ai-pages";

test.use(parityPageOptions);

/** The preview's diagram has no description, which the text would show. */
const fixtureText = JSON.stringify({
  ...JSON.parse(readFixture("online-shop").text),
  description: "",
});

for (const theme of themes) {
  test(`AI-10.1 and CV-19.4 the editor's dialog matches the design preview's in the ${theme} theme`, async ({
    page: real,
    context,
  }, testInfo) => {
    test.setTimeout(120_000);
    const preview = await context.newPage();
    for (const page of [real, preview]) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    }
    await openSample(real, "real", "online-shop", fixtureText);
    await preview.bringToFront();
    await openSample(preview, "preview");
    for (const page of [real, preview]) {
      // The dialog's round corners show nothing of the canvas behind it, which is compared elsewhere.
      await page.addStyleTag({
        content: '[data-slot="dialog-overlay"] { background: black !important; }',
      });
    }

    const comparisons: Comparison[] = [];
    const dialog = "[data-take-to-ai]";
    const compareDialogs = async (label: string, question: string, answer?: string) => {
      for (const page of [preview, real]) {
        await page.bringToFront();
        await openTakeToAi(page);
        await questionField(page).fill(question);
        if (answer !== undefined) {
          await showChangesOf(page, answer);
          await expect(answerFinding(page)).toHaveText("This answer has SQL in place of changes.");
        }
        await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
        await page.mouse.move(0, 0);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
      }
      comparisons.push(
        await compareElements(testInfo, { page: preview }, { page: real }, label, dialog, dialog),
      );
      for (const page of [preview, real]) {
        await page.bringToFront();
        await page.keyboard.press("Escape");
        await expect(takeToAiDialog(page)).toHaveCount(0);
      }
    };
    await compareDialogs(`the whole diagram, ${theme}`, "");
    for (const page of [preview, real]) {
      await page.bringToFront();
      await clickHeader(page, "users");
      await clickHeader(page, "orders", ["Shift"]);
    }
    await compareDialogs(`two tables and a question, ${theme}`, "What do I need for gift cards?");
    await compareDialogs(`an answer in SQL, ${theme}`, "", readAnswerText("faulty/sql.md"));
    expectNoDifferences(comparisons);
  });
}
