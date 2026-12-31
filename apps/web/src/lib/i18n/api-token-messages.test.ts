// What the pages about API tokens say a program can read (AP-01.8).
import { expect, test } from "vitest";

import { apiTokenMessages } from "./api-token-messages.ts";
import { messages } from "./en.ts";

test("AP-01.8 every text about a token that reads says that it reads the whole diagram", () => {
  const texts = [
    apiTokenMessages.description,
    apiTokenMessages.scopeHints.read,
    apiTokenMessages.team.description,
    messages.settingsPages.apiOpenHint,
  ];
  for (const text of texts) {
    expect(text).toContain("read each of them whole");
  }
});
