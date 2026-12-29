// The states of a team's page about API tokens in the design preview (AP-01.7, AP-01.8). The server build
// runs the same page against the real server in tests/server/settings-team-tokens.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/teams`;

/** Each state's address, a text only it has and where that is. */
const states = [
  { name: "tokens", role: "main", text: "Ada Admin (you)" },
  { name: "tokens-empty", role: "main", text: "Nobody has a token for this team." },
  { name: "tokens-member", role: "main", text: "Your role in this team does not allow this." },
  { name: "tokens-revoke", role: "dialog", text: "This token of Bea Member ends in 9f3c." },
] as const;

for (const { name, role, text } of states) {
  test(`AP-01.8 the preview's team page ${name} fits 320 pixels, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(`${previewAddress}/${name}`);
    await expect(page.getByRole(role)).toContainText(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    // The dialog fades in, with too little contrast until then.
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.getAnimations().every((animation) => animation.playState === "finished"),
        ),
      )
      .toBe(true);
    await expectNoAxeViolationsInBothThemes(page, `the team page ${name}`);
  });
}

test("AP-01.8 the preview's team page leads to its tokens, for whoever runs the team", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/owner`);
  await page.getByRole("link", { name: "See the API tokens" }).click();
  await expect(page.getByRole("list", { name: "API tokens" }).getByRole("listitem")).toHaveCount(3);
  await page.goto(`${previewAddress}/member`);
  await expect(page.getByRole("link", { name: "See the groups" })).toBeVisible();
  await expect(page.getByRole("link", { name: "See the API tokens" })).toHaveCount(0);
});
