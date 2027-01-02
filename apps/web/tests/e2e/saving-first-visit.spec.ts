// A first visit asks nothing: a new diagram opens unsaved and its first Save asks where. Preferences
// says where new diagrams go after that (PG-11.4; D6 and D9 of the saving plan). The design preview's own steps are in `saving-dialogs-preview.spec.ts`.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { isChromium } from "./browser-abilities";
import {
  hasRecoveryDraft,
  minutesAgo,
  readSavedDocumentText,
  saveDiagramsInBrowser,
} from "./browser-storage";
import { chooseFileMenuItem, renameDiagram, saveAsDialog, saveInBrowser } from "./diagram-files";
import { readDeviceFile, useDeviceFiles } from "./device-files";
import { firstVisitAnswered } from "./first-visit-answered";

const preferencesDialog = (page: Page) => page.getByRole("dialog", { name: "Preferences" });
const newDiagramDialog = (page: Page) => page.getByRole("dialog", { name: "New diagram" });
const savedDiagramList = (page: Page) => page.getByRole("list", { name: "Your diagrams" });
const saveStatus = (page: Page) => page.getByTestId("saved-state");

/** What this browser remembers about saving. */
async function storedPreferences(page: Page): Promise<unknown> {
  const storedText = await page.evaluate(
    (key) => localStorage.getItem(key),
    firstVisitAnswered.name,
  );
  return storedText === null ? null : JSON.parse(storedText);
}

/** Chooses where new diagrams are saved, in the start page's Preferences. */
async function choosePlace(page: Page, placeName: "On this device" | "In this browser") {
  await page.getByRole("button", { name: "Preferences", exact: true }).click();
  const preferences = preferencesDialog(page);
  await preferences
    .getByLabel("New diagrams are saved", { exact: true })
    .selectOption({ label: placeName });
  await preferences.getByRole("button", { name: "Done" }).click();
  await expect(preferences).toBeHidden();
}

/** New diagram from the list with this name; the editor opens it. */
async function createDiagram(page: Page, diagramName: string) {
  await page.getByRole("button", { name: "New diagram" }).click();
  await newDiagramDialog(page).getByRole("textbox", { name: "Name" }).fill(diagramName);
  await newDiagramDialog(page).getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/]+$`));
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

const diagramIdOf = (page: Page) => new URL(page.url()).pathname.split("/").pop() ?? "";

test.describe("first visit", () => {
  // A browser that is new to the app.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("PG-11.4 nothing asks where to save before the first Save, which opens Save as", async ({
    page,
  }) => {
    await useDeviceFiles(page);
    await page.goto(`${basePath}/`);
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await createDiagram(page, "Draft");
    await expect(saveStatus(page)).toHaveText("not saved yet");
    await expect(saveStatus(page)).toHaveAttribute("title", "Choose where to save this diagram");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await readSavedDocumentText(page, diagramIdOf(page))).toBeNull();

    // Each place says what it means, so Save as is enough by itself.
    await page.keyboard.press("ControlOrMeta+s");
    await expect(saveAsDialog(page).getByRole("radio")).toHaveCount(2);
    await expect(saveAsDialog(page)).toContainText(
      "You pick a folder next; Save writes the file there each time",
    );
    await expect(saveAsDialog(page)).toContainText("Kept in this browser only");
    await page.keyboard.press("Escape");
    await expect(saveAsDialog(page)).toBeHidden();

    await saveInBrowser(page);
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Draft"]);
  });

  test("PG-11.4 work that was never saved is asked about on leaving and offered back", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await createDiagram(page, "Draft");
    const diagramId = diagramIdOf(page);
    const diagramAddress = page.url();
    await renameDiagram(page, "Shop orders");
    await expect.poll(() => hasRecoveryDraft(page, diagramId)).toBe(true);

    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    const question = page.getByRole("dialog", { name: "Save changes before leaving?" });
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();

    const context = page.context();
    await page.close({ runBeforeUnload: false });
    const reopenedPage = await context.newPage();
    await reopenedPage.goto(diagramAddress);
    // Never saved, so the page that says it is not in this browser makes the offer, with its buttons
    // beside the text and not in it as in the editor.
    await expect(reopenedPage.getByTestId("recovery-offer")).toBeVisible();
    await reopenedPage.getByRole("button", { name: "Restore changes" }).click();
    await expect(reopenedPage.getByTestId("editor-title")).toHaveText("Shop orders");
    await expect(saveStatus(reopenedPage)).toHaveText("not saved yet");
  });

  test("PG-11.4 saving to a place leaves new diagrams as Preferences says", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await createDiagram(page, "First");
    await saveInBrowser(page);
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await createDiagram(page, "Second");
    await expect(saveStatus(page)).toHaveText("not saved yet");
  });

  test("PG-11.4 a question that an earlier version stored as on is not asked", async ({ page }) => {
    await page.addInitScript((key) => {
      localStorage.setItem(
        key,
        JSON.stringify({ newDiagramPlace: null, isFirstVisitQuestionOn: true, isAutosaveOn: true }),
      );
    }, firstVisitAnswered.name);
    await page.goto(`${basePath}/`);
    await createDiagram(page, "Draft");
    await expect(saveStatus(page)).toHaveText("not saved yet");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("PG-11.4 In this browser saves new diagrams right away", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await choosePlace(page, "In this browser");
    expect(await storedPreferences(page)).toEqual({
      newDiagramPlace: "browser",
      isAutosaveOn: true,
      lastSavePlace: null,
    });

    await createDiagram(page, "Shop orders");
    await expect(saveStatus(page)).toHaveText("saved now · in this browser");
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Shop orders"]);
  });

  test("PG-11.4 On this device asks for a folder when a new diagram is created and links its file", async ({
    page,
  }) => {
    // The folder window answers a "Projects" folder on this device (D9).
    await useDeviceFiles(page);
    await page.goto(`${basePath}/`);
    await choosePlace(page, "On this device");

    await createDiagram(page, "Orders");
    await expect(page.getByTestId("linked-file")).toHaveText("Projects/Orders.dbts.json");
    await expect(saveStatus(page)).toHaveText("saved now");
    const fileText = (await readDeviceFile(page, "Projects/Orders.dbts.json")) ?? "{}";
    expect((JSON.parse(fileText) as { name?: string }).name).toBe("Orders");

    // Kept in this browser too (PG-09.6), with the file name in the list (PG-09.8).
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(savedDiagramList(page).getByRole("heading")).toHaveText(["Orders"]);
    await expect(savedDiagramList(page)).toContainText("Projects/Orders.dbts.json");
  });

  test("PG-11.4 File > Preferences in the editor shows the same settings, without a question", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await saveDiagramsInBrowser(page, [
      { id: "orders", name: "Orders", dialect: "mysql", tableCount: 3, savedAt: minutesAgo(5) },
    ]);
    await page.goto(`${basePath}/d/orders`);
    await expect(page.getByTestId("editor-title")).toHaveText("Orders");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await chooseFileMenuItem(page, "Preferences...");
    const preferences = preferencesDialog(page);
    await expect(preferences.getByRole("checkbox", { name: /^Ask where/ })).toHaveCount(0);
    const place = preferences.getByLabel("New diagrams are saved", { exact: true });
    await expect(place).toHaveValue("later");
    // Firefox and Safari cannot write files on the device.
    const chosenPlace = isChromium(page) ? "device" : "browser";
    await place.selectOption(chosenPlace);
    await preferences.getByRole("button", { name: "Done" }).click();
    await expect(preferences).toBeHidden();

    // The list's Preferences shows the change.
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await page.getByRole("button", { name: "Preferences", exact: true }).click();
    await expect(place).toHaveValue(chosenPlace);
  });
});
