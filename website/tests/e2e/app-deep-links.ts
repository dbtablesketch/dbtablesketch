// Steps shared by the Pages site's app tests (WS-01, PG-10.1): a diagram created in the app gives the deep links an id.
import { expect, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

// Paths, not whole URLs: the live site may answer on another scheme than the one Pages reports
// (http://shibbir.me redirects to https).
export async function expectPathname(page: Page, pathname: string) {
  await expect(page).toHaveURL((url) => url.pathname === pathname);
}

/** The deep link tests open a diagram the test first creates in the app, saved in this browser. */
export const deepLinkDiagramName = "Deep link diagram";

/**
 * Creates a diagram with New diagram and returns its id, the last part of its editor path. The
 * beta's app is under `${basePath}/next` (WS-04).
 */
export async function createDiagramInApp(page: Page, siteBasePath = basePath): Promise<string> {
  await page.goto(`${siteBasePath}/app/`);
  await page.getByRole("button", { name: "New diagram" }).click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(deepLinkDiagramName);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expectAppAtDeepLinkDiagram(page);
  const editorPathPrefix = `${siteBasePath}/app/d/`;
  const pathname = new URL(page.url()).pathname;
  expect(pathname.startsWith(editorPathPrefix)).toBe(true);
  return pathname.slice(editorPathPrefix.length);
}

export async function expectAppAtDeepLinkDiagram(page: Page) {
  await expect(page.getByTestId("editor-title")).toHaveText(deepLinkDiagramName);
}
