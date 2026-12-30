// The Assistant section in the design preview (AI-01.1, AI-11.1 to AI-11.3, AI-11.8), each state of it.
// On a server it is in tests/server/assistant-settings.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { expectNoSidewaysScrolling } from "./team-groups-pages";

const previewAddress = `${basePath}/design-preview/assistant`;

/** Each state's address and a text only it has. */
const states = [
  { name: "off", text: "Set an address and a model and save first." },
  { name: "on", text: "A key is saved." },
  { name: "unencrypted", text: "the key and the diagrams travel unencrypted" },
  { name: "environment", text: "Set by the environment." },
  { name: "key-again", text: "the key must be entered again" },
  { name: "last-failure", text: "Status 402, code assistant_out_of_credit." },
  { name: "test-passed", text: "example-model read the whole request and called the tool." },
  { name: "test-failed-connect", text: "The test failed at the connection." },
  { name: "test-failed-tls", text: "The test failed at securing the connection." },
  { name: "test-failed-sign-in", text: "status 401 and the code invalid_api_key" },
  { name: "test-failed-model", text: "The test failed at the model." },
  { name: "test-failed-tools", text: "The test failed at calling a tool." },
  { name: "test-failed-context", text: "The test failed at the length of the request." },
];

const section = (page: Page) => page.getByRole("region", { name: "Assistant" });

for (const { name, text } of states) {
  test(`AI-01.1 the preview's Assistant section ${name} fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${previewAddress}/${name}`);
    await expect(section(page)).toContainText(text);
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the Assistant section ${name}`);
  });
}

test("AI-11.1 the admin sets a provider up, tests it and turns it on by keyboard", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/off`);
  const testButton = page.getByRole("button", { name: "Send a test request" });
  const saveButton = page.getByRole("button", { name: "Save assistant settings" });
  const assistantSwitch = page.getByRole("switch", { name: "Turn the assistant on" });
  await expect(testButton).toBeDisabled();
  await expect(assistantSwitch).not.toBeChecked();

  const kind = page.getByRole("combobox", { name: "Kind of provider" });
  await kind.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox", { name: "Address" })).toBeFocused();
  await page.keyboard.type("http://localhost:11434/v1");
  await page.keyboard.press("Tab");
  await page.keyboard.type("example-model");
  await expect(section(page)).not.toContainText("travel unencrypted");
  await page.keyboard.press("Tab");
  await page.keyboard.type("a-key-of-the-test");
  await expect(section(page)).toContainText("travel unencrypted");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("assistant-saved")).toHaveText("Assistant settings saved.");
  await expect(page.getByLabel("Key", { exact: true })).toHaveValue("");

  await testButton.press("Enter");
  await expect(page.getByTestId("assistant-test-passed")).toContainText("called the tool");

  await assistantSwitch.press("Space");
  await saveButton.press("Enter");
  await expect(page.getByTestId("assistant-saved")).toHaveText("Assistant settings saved.");
  await expect(assistantSwitch).toBeChecked();
});

test("AI-01.1 the reasoning effort is asked for only where it is sent", async ({ page }) => {
  await page.goto(`${previewAddress}/on`);
  const reasoningEffort = page.getByRole("textbox", { name: "Reasoning effort" });
  await expect(reasoningEffort).toBeVisible();
  await page.getByRole("combobox", { name: "Kind of provider" }).selectOption("anthropic");
  await expect(reasoningEffort).toHaveCount(0);
  await expect(section(page)).toContainText("https://api.anthropic.com/v1");
});

test("AI-11.8 the admin sees what everybody together used in the last 30 days", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/on`);
  const recentUsage = page.getByTestId("assistant-recent-usage");
  await expect(recentUsage.getByRole("heading", { name: "Last 30 days" })).toBeVisible();
  await expect(recentUsage.getByRole("definition")).toHaveText(["128", "3,950,400", "86,200"]);
});
