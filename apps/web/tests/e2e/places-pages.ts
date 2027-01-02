// What a diagram list without places must not show (DM-06.7), for the static build and /draw.
import { expect, type Page } from "@playwright/test";

/** The list has a diagram, and nothing of places, teams, folders, invitations or access. */
export async function expectNoPlacesOnList(page: Page): Promise<void> {
  const list = page.getByRole("list", { name: "Your diagrams" });
  await expect(list.getByRole("article")).toHaveCount(1);
  await expect(page.locator("[data-place-switcher]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New folder" })).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Folders" })).toHaveCount(0);
  await expect(
    page.getByText(/^\s*(personal|shared with me|new team|all team diagrams|manage access)\s*$/i),
  ).toHaveCount(0);
}
