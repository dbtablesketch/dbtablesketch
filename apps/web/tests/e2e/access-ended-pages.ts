// The banner of an editor whose save was refused because the person's access ended (TM-03.5), shared by
// the design preview and the server build.
import type { Page } from "@playwright/test";

export const endedSentences = {
  lowered: "You can no longer edit this diagram.",
  gone: "You no longer have access to this diagram.",
} as const;

export const accessEndedBanner = (page: Page) =>
  page.getByRole("complementary", { name: "Your access has changed" });
