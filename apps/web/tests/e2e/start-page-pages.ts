// The start page's templates and tools, shared by the specs of the static and the server build.
import { expect, type Page } from "@playwright/test";

const templateList = (page: Page) => page.getByRole("list", { name: "Templates" });

export const templateCards = (page: Page) => templateList(page).getByRole("button");

export const templateCard = (page: Page, templateName: string) =>
  templateList(page).getByRole("button", { name: templateName, exact: true });

/** Chooses a template and waits until the editor shows its diagram. */
export async function chooseTemplate(page: Page, templateName: string): Promise<void> {
  await templateCard(page, templateName).click();
  await expect(page).toHaveURL(/\/d\/[^/?#]+$/);
  await expect(page.getByTestId("editor-title")).toHaveText(templateName);
}

/** No saved diagram's card reaches beyond the page's column, whose edges the templates' list has. */
export async function expectCardsInTheColumn(page: Page): Promise<void> {
  const column = (await templateList(page).boundingBox())!;
  const cards = await page
    .getByRole("list", { name: "Your diagrams" })
    .getByRole("article")
    .evaluateAll((articles) =>
      articles.map((article) => {
        const { left, right } = article.getBoundingClientRect();
        return { left, right };
      }),
    );
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) {
    expect(card.left).toBeCloseTo(column.x, 0);
    expect(card.right).toBeCloseTo(column.x + column.width, 0);
  }
}

/** The cards of the section Tools. */
export const startPageTools = (page: Page) => page.getByRole("list", { name: "Tools" });
