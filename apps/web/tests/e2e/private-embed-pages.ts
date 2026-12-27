// Steps of a private diagram's embed (SH-05), shared by the design preview and the server build. The
// embed is looked at on its own or inside another page, so the steps take the frame it is in.
import { expect, type Frame } from "@playwright/test";

export const signInTitle = "Sign in to see this diagram.";
export const noAccessTitle = "You do not have access to this diagram.";

export const frameButton = (frame: Frame, name: string) =>
  frame.getByRole("button", { name, exact: true });

/** The message in place of the diagram, with nothing of the diagram beside it. */
export async function expectFrameMessage(frame: Frame, title: string): Promise<void> {
  await expect(frame.getByTestId("shared-message")).toHaveText(title);
  await expect(frame.locator("[data-table-node]")).toHaveCount(0);
  await expect(frame.getByTestId("shared-diagram-name")).toHaveCount(0);
}
