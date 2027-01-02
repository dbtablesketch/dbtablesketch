// What a text could have done to a page that the app did not mean (DS-10.2, AI-01.8), wherever it shows.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, type Page } from "@playwright/test";

import { attackTexts } from "../../src/lib/features/discussions/message-text/attack-texts";
import { reviewList } from "../e2e/change-review-pages";
import { assistantPanel } from "./assistant-steps";

/** Notes each dialog and each request to another origin. Call it before anything could cause one. */
export function followAttacks(
  page: Page,
  origin: string,
): { dialogs: string[]; foreignRequests: string[] } {
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  const foreignRequests: string[] = [];
  page.on("request", (request) => {
    const { origin: requestOrigin, protocol } = new URL(request.url());
    if (protocol.startsWith("http") && requestOrigin !== origin) {
      foreignRequests.push(request.url());
    }
  });
  return { dialogs, foreignRequests };
}

/** Every element on the whole page that one of `attackTexts` made, or that has a script or address of it. */
export function readTracesOfAttacks(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("*")]
      .filter(
        (element) =>
          element.tagName === "IFRAME" ||
          (["SCRIPT", "STYLE"].includes(element.tagName) &&
            /alert\(1\)|other\.example/.test(element.textContent)) ||
          [...element.attributes].some(
            ({ name, value }) =>
              /^on/i.test(name) ||
              (name === "src" && value === "x") ||
              (["src", "srcdoc", "href", "action", "formaction"].includes(name) &&
                /^\s*(?:javascript|vbscript|data:text|blob|file):?|other\.example|alert\(1\)/i.test(
                  value,
                )),
          ),
      )
      .map((element) => element.outerHTML.slice(0, 200)),
  );
}

/** The assistant's panel has one link, the app's own to the person's key (AI-13.4), and none of a text. */
export async function expectNoLinkOfAttacks(page: Page): Promise<void> {
  const links = assistantPanel(page).getByRole("link");
  await expect(links).toHaveCount(1);
  await expect(links).toHaveText("Change");
  await expect(links).toHaveAttribute("href", "/settings/account#own-ai-key");
}

export const imageText = "<img src=x onerror=alert(1)>";

/** Each text as the name and the comment of a table and of its column, and as a note. */
export const attackOperations: Operation[] = attackTexts.flatMap((text, number): Operation[] => [
  {
    op: "table.add",
    table: {
      id: `new_table_${number}`,
      name: text,
      comment: text,
      columns: [
        {
          id: `new_column_${number}`,
          name: text,
          comment: text,
          type: { name: "bigint", params: [], array_dims: 0 },
        },
      ],
    },
  },
  { op: "note.add", note: { id: `new_note_${number}`, name: text, content: text } },
]);

/** Scrolls through the whole list, of which only the rows near the view are drawn. */
export async function readTracesInReviewList(page: Page): Promise<string[]> {
  const traces: string[] = [];
  let isAtEnd = false;
  while (!isAtEnd) {
    traces.push(...(await readTracesOfAttacks(page)));
    isAtEnd = await reviewList(page).evaluate(async (list) => {
      const scrollTopBefore = list.scrollTop;
      list.scrollTop += list.clientHeight;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return list.scrollTop === scrollTopBefore;
    });
  }
  return traces;
}
