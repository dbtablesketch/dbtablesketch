// Work that was never saved is on the playground's start page too (PG-08.11): the steps of
// tests/e2e/unsaved-work.spec.ts on /draw, signed out, against the real binary.
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import {
  discardUnsavedWork,
  openUnsavedWorkAgain,
  reloadUntouchedDiagram,
} from "../e2e/unsaved-work-steps";
import { setUpThroughApi } from "./account-steps";
import { test } from "./server-fixture";

// A browser that is new to the app.
test.use({ storageState: { cookies: [], origins: [] } });

// The admin's cookie is the `request` fixture's own, so the page stays signed out.
test.beforeEach(async ({ request }) => {
  await setUpThroughApi(request);
});

test("PG-08.11 on /draw work that was never saved is listed after the tab was closed, and opens again", async ({
  page,
}) => {
  await openUnsavedWorkAgain(page, playgroundDiagrams);
});

test("PG-08.12 on /draw a new diagram opens again after a reload, unsaved and without a question", async ({
  page,
}) => {
  await reloadUntouchedDiagram(page, playgroundDiagrams);
});

test("PG-08.11 on /draw Discard asks first and then throws the work away", async ({ page }) => {
  await discardUnsavedWork(page, playgroundDiagrams);
});
