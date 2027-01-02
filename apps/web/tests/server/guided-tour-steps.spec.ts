// Every step of the guided tour at its control on a server (NV-10.4), which has one more, about sharing,
// and the tour's end there (NV-10.5).
import {
  expectStepAtItsControl,
  expectTourPage,
  tourBubble,
  tourButton,
  tourEnd,
} from "../e2e/guided-tour-pages";
import { setUpThroughApi } from "./account-steps";
import { expect, test } from "./server-fixture";

const stepTotal = 10;

for (const viewport of [
  { width: 360, height: 740 },
  { width: 1440, height: 900 },
]) {
  test(`NV-10.4 every step is at its control on a server at ${viewport.width} px`, async ({
    page,
  }) => {
    await setUpThroughApi(page.request);
    await page.setViewportSize(viewport);
    await page.goto("/tour");
    await expectTourPage(page);
    for (let stepIndex = 0; stepIndex < stepTotal; stepIndex++) {
      await expectStepAtItsControl(page, stepIndex, stepTotal);
      await tourButton(page, stepIndex === stepTotal - 1 ? "Finish" : "Next").click();
    }
    await expect(tourEnd(page)).toBeVisible();
  });
}

test("NV-10.5 skipped on a server, the tour offers a new diagram and begins at the first step again", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await page.goto("/tour");
  await expectTourPage(page);
  await tourButton(page, "Next").click();
  await expectStepAtItsControl(page, 1, stepTotal);
  await page.keyboard.press("Escape");
  await expect(tourBubble(page)).toHaveCount(0);
  await tourEnd(page).getByRole("button", { name: "New diagram" }).click();
  await expect(page.getByRole("dialog", { name: "New diagram" })).toBeVisible();
  await page.goto("/tour");
  await expectTourPage(page);
});
