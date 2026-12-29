// The states of the page about API tokens in the design preview (AP-01.8). The server build runs the same
// page against the real server in tests/server/settings-tokens.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/tokens`;

/** Each state's address, a text only it has, where that is, and the criterion it is about. */
const states = [
  { criterion: "AP-01.8", name: "list", role: "main", text: "Never used" },
  { criterion: "AP-01.8", name: "empty", role: "main", text: "You have no tokens yet." },
  { criterion: "AP-10.8", name: "closed", role: "main", text: "has turned the API off." },
  { criterion: "AP-01.8", name: "failed", role: "main", text: "Could not reach the server." },
  { criterion: "AP-01.8", name: "new", role: "dialog", text: "Your password" },
  { criterion: "AP-01.8", name: "new-refused", role: "dialog", text: "not your current password" },
  {
    criterion: "AP-01.8",
    name: "new-sign-in-again",
    role: "dialog",
    text: "To show that it is you",
  },
  { criterion: "AP-01.8", name: "made", role: "dialog", text: "It is not shown again" },
  { criterion: "AP-01.8", name: "revoke", role: "dialog", text: "stops working at once" },
] as const;

for (const { criterion, name, role, text } of states) {
  test(`${criterion} the preview's tokens page ${name} fits 320 pixels, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(`${previewAddress}/${name}`);
    await expect(page.getByRole(role)).toContainText(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    // A dialog and a button that was off fade in, with too little contrast until then.
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.getAnimations().every((animation) => animation.playState === "finished"),
        ),
      )
      .toBe(true);
    await expectNoAxeViolationsInBothThemes(page, `the tokens preview ${name}`);
  });
}

test("AP-01.8 the static build has no API tokens in its settings, nor their page", async ({
  page,
}) => {
  for (const path of ["settings", "settings/tokens", "settings/teams/some-team/tokens"]) {
    await page.goto(`${basePath}/${path}`);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
    await expect(page.getByText("API tokens")).toHaveCount(0);
  }
});
