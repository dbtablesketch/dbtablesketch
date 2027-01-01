// The guided tour (NV-10) in the app that the worker keeps (PG-18): it opens without a network, and
// neither a new version nor a file that the system hands over comes between its steps.
import type { Page } from "@playwright/test";

import { putDeviceFile, useDeviceFiles } from "../e2e/device-files";
import { blogFileText } from "../e2e/diagram-files";
import {
  expectStepAtItsControl,
  expectTourPage,
  tourBubble,
  tourButton,
  tourEnd,
  walkToTheEnd,
} from "../e2e/guided-tour-pages";
import { launchConsumerCount, launchWithFiles, useLaunchQueue } from "../e2e/launched-files-steps";
import { appBasePath, appVersions } from "./app-versions";
import { expect, test } from "./offline-app-test";
import {
  expectNewVersionOffered,
  newVersionMessage,
  offlineAppDiagrams,
  openWithWorker,
  reloadToSecondVersion,
  versionRunBy,
} from "./offline-app-steps";
import { endVisitAndGoOffline, expectNothingAsked, openTabOffline } from "./offline-visit-steps";

const tourAddress = `${appBasePath}/tour`;
const stepTotal = 9;

async function goToStartPageFromTour(page: Page): Promise<void> {
  await tourButton(page, "Skip tour").click();
  await tourEnd(page).getByRole("link", { name: "Go to the start page" }).click();
  await expect(page).toHaveURL(offlineAppDiagrams.listAddress);
}

// No page loads the tour's code ahead (NV-10.6): only the worker has it.
test("PG-18.2 NV-10.4 the tour opens at its address without a network, and every step is at its control", async ({
  appServer,
  context,
  page,
}) => {
  await page.goto(offlineAppDiagrams.listAddress);
  const timeOffline = await endVisitAndGoOffline(page, appServer);

  const tourPage = await openTabOffline(context, tourAddress);
  await expectTourPage(tourPage);
  for (let stepIndex = 0; stepIndex < stepTotal; stepIndex++) {
    await expectStepAtItsControl(tourPage, stepIndex, stepTotal);
    await tourButton(tourPage, stepIndex === stepTotal - 1 ? "Finish" : "Next").click();
  }
  await expect(tourEnd(tourPage)).toBeVisible();
  expectNothingAsked(timeOffline);
});

test("PG-18.4 NV-10.5 a new version is not offered over the tour, but on the page after it", async ({
  appServer,
  context,
  page,
}) => {
  // A whole version is loaded, and the whole tour taken.
  test.slow();
  await openWithWorker(page);
  await page.goto(tourAddress);
  await expectTourPage(page);
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");

  // Another tab finds the version, which then waits for the tour's tab too.
  appServer.switchTo(appVersions.second.buildFolder);
  const otherPage = await context.newPage();
  await otherPage.goto(offlineAppDiagrams.listAddress);
  await expectNewVersionOffered(otherPage);
  await walkToTheEnd(page, () => expect(newVersionMessage(page)).toHaveCount(0));

  await tourEnd(page).getByRole("link", { name: "Go to the start page" }).click();
  await expect(page).toHaveURL(offlineAppDiagrams.listAddress);
  await expectNewVersionOffered(page);
  expect(await versionRunBy(page)).toBe("first");
});

test("PG-18.5 NV-10.5 the tour goes on at its step when another tab changes to a new version", async ({
  appServer,
  context,
  page,
}) => {
  // A whole version is loaded, and the whole tour taken.
  test.slow();
  await openWithWorker(page);
  await page.goto(tourAddress);
  await expectTourPage(page);
  await tourButton(page, "Next").click();
  await expectStepAtItsControl(page, 1, stepTotal);

  appServer.switchTo(appVersions.second.buildFolder);
  const otherPage = await context.newPage();
  await otherPage.goto(offlineAppDiagrams.listAddress);
  await expectNewVersionOffered(otherPage);
  await reloadToSecondVersion(otherPage);

  await expect(tourBubble(page)).toContainText(`2 of ${stepTotal}`);
  for (let stepIndex = 1; stepIndex < stepTotal; stepIndex++) {
    await expectStepAtItsControl(page, stepIndex, stepTotal);
    await tourButton(page, stepIndex === stepTotal - 1 ? "Finish" : "Next").click();
  }
  await expect(tourEnd(page)).toBeVisible();
  expect(await versionRunBy(page)).toBe("first");
});

test("PG-18.7 NV-10.5 a page that began with the tour takes no file from the system, nor does the start page after it", async ({
  page,
}) => {
  await useDeviceFiles(page);
  await useLaunchQueue(page);
  await page.goto(offlineAppDiagrams.listAddress);
  await putDeviceFile(page, "blog.dbts.json", blogFileText);

  await launchWithFiles(page, tourAddress, ["blog.dbts.json"]);
  await expectTourPage(page);
  expect(await launchConsumerCount(page)).toBe(0);
  await goToStartPageFromTour(page);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  expect(await launchConsumerCount(page)).toBe(0);
});
