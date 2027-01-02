// Long answers and long chats for the tests of the assistant, and for the measurement of their speed.
import type { Operation } from "@dbtablesketch/core-protocol";
import type { Page } from "@playwright/test";

import type { ChatMessage } from "../../src/lib/features/assistant/assistant-chat";
import { openAgreedAssistant } from "./assistant-steps";

/** Tables with ten columns each, as a model writes them. */
export function addTables(firstNumber: number, count: number): Operation[] {
  return Array.from({ length: count }, (_, index): Operation => {
    const name = `ward_${firstNumber + index}`;
    return {
      op: "table.add",
      table: {
        id: `new_${name}`,
        name,
        columns: Array.from({ length: 10 }, (_, position) => ({
          id: `new_${name}_${position}`,
          name: position === 0 ? "id" : `value_${position}`,
          type: { name: "bigint", params: [], array_dims: 0 },
          primary_key: position === 0,
        })),
      },
    };
  });
}

/**
 * Paragraphs with names of tables, lists and code: about 128,000 tokens of four characters, or this many
 * characters.
 */
export function longText(characterCount = 512_000): string {
  const blocks: string[] = [];
  let length = 0;
  for (let number = 0; length < characterCount; number += 1) {
    const block = [
      `Part ${number} is about \`orders\`, **which** has one row for each order, and \`ward_${number}\`.`,
      `- \`users\` has the person\n- \`ward_${number}\` has where they are\n- the rest is in \`payments\``,
      `\`\`\`sql\nSELECT orders.id FROM orders WHERE orders.id = ${number};\n\`\`\``,
    ][number % 3]!;
    blocks.push(block);
    length += block.length + 2;
  }
  return [...blocks, endOfLongText].join("\n\n");
}

/** The last paragraph of `longText`. */
export const endOfLongText = "This is the end of it.";

/**
 * Waits until the page has drawn a long text to its end, which can be after the answer has ended: each
 * frame draws only so much of it. A script looks at the last paragraphs alone. A check of Playwright's
 * that does not hold yet looks through the whole page each time, and the page then hardly draws.
 */
export async function waitForEndOfLongText(page: Page): Promise<void> {
  await page.waitForFunction(
    (endText) =>
      [...document.querySelectorAll("[data-assistant-panel] p")]
        .slice(-20)
        .some((paragraph) => paragraph.textContent?.trim() === endText),
    endOfLongText,
    { polling: 250, timeout: 60_000 },
  );
}

/** A chat of 200 messages, with 100 answers of about 8,000 characters. */
export function longChat(): ChatMessage[] {
  const text = longText(8_000);
  return Array.from({ length: 100 }, (_, number): ChatMessage[] => [
    { id: `question-${number}`, author: "person", text: `Question ${number}` },
    {
      id: `answer-${number}`,
      author: "assistant",
      text,
      status: "finished",
      addedTableCount: 0,
      suggestion: null,
      leftOutReasons: [],
    },
  ]).flat();
}

/**
 * Waits for this text in an element of the page, or for this value of its attribute, without looking
 * again and again as `expect` does: each look is a task of the page that is measured.
 */
export function waitInPage(
  page: Page,
  { selector, attribute, value }: { selector: string; attribute?: string; value: string },
): Promise<void> {
  return page.evaluate(
    ([elementSelector, attributeName, wantedValue]) =>
      new Promise<void>((resolve) => {
        const element = document.querySelector(elementSelector)!;
        const observer = new MutationObserver(finishWhenThere);
        function finishWhenThere() {
          const found =
            attributeName === null ? element.textContent : element.getAttribute(attributeName);
          if (found === wantedValue) {
            observer.disconnect();
            resolve();
          }
        }
        observer.observe(
          element,
          attributeName === null
            ? { childList: true, characterData: true, subtree: true }
            : { attributes: true },
        );
        finishWhenThere();
      }),
    [selector, attribute ?? null, value] as const,
  );
}

/** Loads the diagram again, now that there is an assistant, and opens the panel. */
export async function openPanelAgain(page: Page): Promise<void> {
  await page.reload();
  await openAgreedAssistant(page);
  await page.waitForLoadState("networkidle");
}
