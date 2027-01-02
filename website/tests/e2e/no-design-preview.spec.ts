// DR-08.6: the app as the site publishes it has no design preview. website.yml also looks for its code
// in the built files (scripts/design-preview-flag.ts --site).
import { expect } from "@playwright/test";

import { test } from "./checkout-site";
import { expectNoDesignPreview } from "./no-design-preview-steps";

test("DR-08.6 /d/online-shop is an unknown diagram in the site's app, and /design-preview/ no page", async ({
  checkoutPath,
  page,
}) => {
  await expectNoDesignPreview(page, `${checkoutPath}/app`);
  await page.goto(`${checkoutPath}/app/d/online-shop`);
  await expect(page.getByText("This diagram is not in this browser")).toBeVisible();
});

test("DR-08.6 no text for agents and no docs page in it names the design preview", async ({
  checkoutPath,
  request,
}) => {
  for (const fileName of ["llms.txt", "llms-full.txt", "agents.md"]) {
    const answer = await request.get(`${checkoutPath}/${fileName}`);
    expect(answer.status(), fileName).toBe(200);
    expect(await answer.text(), fileName).not.toMatch(/design[ -]preview|\/d\/online-shop\b/i);
  }
});
