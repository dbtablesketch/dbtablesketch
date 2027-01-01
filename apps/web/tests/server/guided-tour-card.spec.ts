// The guided tour's offer on a server's start page (NV-10.1): kept by the account, so two people in one
// browser each get their own, and only for somebody who can open no diagram at all.
import type { Page } from "@playwright/test";

import {
  expectTourCardInItsPlace,
  expectTourPage,
  tourCard,
  watchForTourCard,
} from "../e2e/guided-tour-pages";
import { admin, openSignUpThroughApi, setUpThroughApi, signInPage } from "./account-steps";
import { cardOf, storeDiagram } from "./dashboard-pages";
import { makeGuest } from "./guest-steps";
import { expect, test } from "./server-fixture";
import { cleo, createTeam, joinTeam, signUpInPage } from "./team-steps";

const firstUse = (page: Page) => page.locator("[data-dashboard-first-use]");

/** Opens the empty dashboard and waits until nothing is asked any more. */
async function openEmptyDashboard(page: Page): Promise<void> {
  await page.goto("/");
  await expect(firstUse(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
}

test("NV-10.1 two accounts in one browser each get the card, and each answer is its account's", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await openSignUpThroughApi(page.request, true);
  await openEmptyDashboard(page);
  await expectTourCardInItsPlace(page, firstUse(page));
  await tourCard(page).getByRole("button", { name: "No thanks" }).click();
  await expect(tourCard(page)).toHaveCount(0);

  await signUpInPage(page, cleo);
  await openEmptyDashboard(page);
  await tourCard(page).getByRole("button", { name: "Start the tour" }).click();
  await expect(page).toHaveURL(/\/tour$/);
  await expectTourPage(page);
  await openEmptyDashboard(page);
  await expect(tourCard(page)).toHaveCount(0);

  await page.request.post("/api/auth/sign-out");
  await signInPage(page, admin);
  await openEmptyDashboard(page);
  await expect(tourCard(page)).toHaveCount(0);
});

test("NV-10.1 an account with a diagram never gets the card, nor once the diagram is deleted", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, { name: "Orders" });
  const hasShownCard = await watchForTourCard(page);
  await page.goto("/");
  await expect(cardOf(page, diagramId)).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(await hasShownCard()).toBe(false);

  const deleted = await page.request.delete(`/api/diagrams/${diagramId}`);
  expect(deleted.ok()).toBe(true);
  await openEmptyDashboard(page);
  expect(await hasShownCard()).toBe(false);
});

test("NV-10.1 somebody with a team's diagram, or one shared with them, gets no card on an empty Personal", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const teamId = await createTeam(request, "Online shop");
  await signUpInPage(page, cleo);
  await joinTeam(request, page.request, teamId, { email: cleo.email, role: "member" });

  // A team without a diagram is nothing to have seen yet.
  await openEmptyDashboard(page);
  await expect(tourCard(page)).toBeVisible();

  await storeDiagram(request, { name: "Orders" }, teamId);
  const hasShownCard = await watchForTourCard(page);
  await openEmptyDashboard(page);
  expect(await hasShownCard()).toBe(false);
});

test("NV-10.1 a guest of one diagram gets no card on an empty Personal", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const diagramId = await storeDiagram(request, { name: "Orders" });
  await signUpInPage(page, cleo);
  await makeGuest(request, page, diagramId, "view");
  const hasShownCard = await watchForTourCard(page);
  await openEmptyDashboard(page);
  expect(await hasShownCard()).toBe(false);
});

test("NV-10.1 the playground has no card, since the tour there needs an account", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const hasShownCard = await watchForTourCard(page);
  await page.goto("/draw");
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  expect(await hasShownCard()).toBe(false);
});
