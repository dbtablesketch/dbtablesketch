// DR-08.6: the server's app as the image has it, which is the one people get: the jobs of the server's
// other browser tests have a build with the design preview. scripts/ci/docker-image-checks.ts looks
// for the preview's code in the image's binary. Runs after docker-smoke.spec.ts, which needs a server
// that is not set up yet; this one sets it up itself when it runs alone.
import { expect, test } from "@playwright/test";

import { admin, signInPage } from "../server/account-steps";

test("DR-08.6 /d/online-shop is an unknown diagram on a server and in /draw, and /design-preview/ no page", async ({
  page,
}) => {
  const setup = await page.request.post("/api/setup", {
    data: { name: admin.name, email: admin.email, password: admin.password },
  });
  if (!setup.ok()) {
    await signInPage(page, admin);
  }

  await page.goto("/d/online-shop");
  await expect(page.getByText("This diagram is not on this server")).toBeVisible();

  await page.goto("/draw/d/online-shop");
  await expect(page.getByText("This diagram is not in this browser")).toBeVisible();

  await page.goto("/design-preview/places");
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await expect(page.getByText("Not Found", { exact: true })).toBeVisible();
});
