// The banners of an editor whose person's access (TM-03.5, RT-04.3) or session (RT-04.4) ended, shared by
// the design preview and the server build.
import type { Page } from "@playwright/test";

export const endedSentences = {
  lowered: "You can no longer edit this diagram.",
  gone: "You no longer have access to this diagram.",
  deleted: "This diagram was deleted.",
} as const;

export const accessEndedBanner = (page: Page) =>
  page.getByRole("complementary", { name: "Your access has changed" });

export const signedOutBanner = (page: Page) =>
  page.getByRole("complementary", { name: "Your session has ended" });

export const signedOutSentences = {
  signedOut: "You have been signed out.",
  otherAccount: "You are signed in with another account now.",
} as const;
