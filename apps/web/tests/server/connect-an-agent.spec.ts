// Connect an agent at /settings/tokens (MC-05.3, MC-05.5), against the real binary.
import type { Page } from "@playwright/test";

import { expectNoSidewaysScroll } from "../e2e/invitation-mails-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { admin, member, setUpThroughApi, signInPage } from "./account-steps";
import { makeToken, newToken, dialog } from "./api-token-steps";
import { expect, test } from "./server-fixture";
import { makeTeamOfThree } from "./team-steps";

const programs = [
  { name: "Claude Code", file: ".mcp.json", reference: "${DBTABLESKETCH_TOKEN}" },
  { name: "Codex", file: ".codex/config.toml", reference: '"DBTABLESKETCH_TOKEN"' },
  { name: "Grok Build", file: ".cursor/mcp.json", reference: "${env:DBTABLESKETCH_TOKEN}" },
  { name: "VS Code", file: ".mcp.json", reference: "${DBTABLESKETCH_TOKEN}" },
] as const;

const section = (page: Page) => page.getByRole("region", { name: "Connect an agent" });
const programTab = (page: Page, name: string) => section(page).getByRole("tab", { name });
const setupText = (page: Page) => section(page).getByTestId("agent-setup-text");
const copyButton = (page: Page) => section(page).getByRole("button", { name: "Copy" });

test("MC-05.3 each tab has the address and no token, and Copy gives exactly the shown text", async ({
  page,
  context,
  request,
  server,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await page.goto("/settings/tokens");
  const tokenText = await makeToken(page, "My agent", admin.password);
  await dialog(page).getByRole("button", { name: "Done" }).click();
  await expect(section(page)).toContainText("DBTABLESKETCH_TOKEN");
  await expect(section(page).getByRole("tab")).toHaveText(programs.map(({ name }) => name));

  for (const { name, file, reference } of programs) {
    await programTab(page, name).click();
    await expect(section(page).getByRole("tabpanel", { name })).toContainText(file);
    await expect(setupText(page)).toContainText(`"${server.origin}/mcp"`);
    await expect(setupText(page)).toContainText(reference);
    const shownText = await setupText(page).textContent();
    expect(shownText?.includes(tokenText)).toBe(false);
    await copyButton(page).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(shownText);
  }
});

test("MC-05.5 the tabs and Copy work by keyboard, and the chosen program is remembered", async ({
  page,
  context,
  request,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await page.goto("/settings/tokens");
  await programTab(page, "Claude Code").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(programTab(page, "VS Code")).toBeFocused();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await expect(programTab(page, "Codex")).toBeFocused();
  await expect(programTab(page, "Codex")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Tab");
  await expect(copyButton(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("[mcp_servers.dbtablesketch]");

  await page.reload();
  await expect(programTab(page, "Codex")).toHaveAttribute("aria-selected", "true");
});

test("MC-05.5 axe finds nothing in any tab, and the section fits 320 pixels", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await page.goto("/settings/tokens");
  await page.setViewportSize({ width: 320, height: 700 });
  for (const { name } of programs) {
    await programTab(page, name).click();
    await expect(programTab(page, name)).toHaveAttribute("aria-selected", "true");
    await expectNoSidewaysScroll(page);
    await expectNoAxeViolationsInBothThemes(page, `Connect an agent, ${name}`);
  }
});

test("MC-05.5 the section is not there while the API is off, and comes back with it", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  for (const isOpen of [false, true]) {
    const saved = await request.put("/api/instance/settings", { data: { api_open: isOpen } });
    expect(saved.status()).toBe(200);
    await page.goto("/settings/tokens");
    await expect(newToken(page)).toBeVisible();
    await expect(section(page)).toHaveCount(isOpen ? 1 : 0);
  }
});

test("MC-05.3 the page of a team's tokens does not have the section", async ({ page, request }) => {
  const teamId = await makeTeamOfThree(page, request);
  await signInPage(page, member);
  await page.goto("/settings/tokens");
  await expect(section(page)).toBeVisible();
  await signInPage(page, admin);
  await page.goto(`/settings/teams/${teamId}/tokens`);
  await expect(page.getByText("Nobody has a token for this team.")).toBeVisible();
  await expect(section(page)).toHaveCount(0);
});

test.describe("with a public address", () => {
  test.use({ serverSettings: { DBTABLESKETCH_PUBLIC_URL: "http://localhost:9/diagrams" } });

  test("MC-05.3 the settings have the public address with its path, not the one the page was opened at", async ({
    page,
    request,
    server,
  }) => {
    await setUpThroughApi(request);
    await signInPage(page, admin);
    await page.goto("/settings/tokens");
    await expect(setupText(page)).toContainText('"http://localhost:9/diagrams/mcp"');
    await expect(setupText(page)).not.toContainText(server.origin);
  });
});
