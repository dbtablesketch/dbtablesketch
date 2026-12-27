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

/** The cards of the section Tools. */
export const startPageTools = (page: Page) => page.getByRole("list", { name: "Tools" });
