// The admin's switch for the API for programs on /settings/instance (AP-10.8), against the real
// binary with a token made through the API.
import type { APIRequestContext, Page } from "@playwright/test";

import { admin, openInstanceSettings, setUpThroughApi, signInPage } from "./account-steps";
import { expect, test } from "./server-fixture";

/** Makes a token for the admin's own diagrams with `request`, which holds the admin's cookie. */
async function makeApiToken(request: APIRequestContext): Promise<string> {
  const answer = await request.post("/api/account/tokens", {
    data: {
      name: "Schema script",
      team_id: null,
      scope: "read",
      expires_in_days: 90,
      current_password: admin.password,
    },
  });
  expect(answer.status()).toBe(201);
  const made = (await answer.json()) as { token: string };
  return made.token;
}

/** Lists the diagrams the token opens, as a program does. */
function listDiagrams(request: APIRequestContext, apiToken: string) {
  return request.get("/v1/diagrams", { headers: { Authorization: `Bearer ${apiToken}` } });
}

async function saveSettings(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("settings-saved")).toHaveText("Settings saved.");
}

test("AP-10.8 the admin turns the API off and on again, and the same token works", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const apiToken = await makeApiToken(request);
  await signInPage(page, admin);
  await openInstanceSettings(page);

  const apiSwitch = page.getByRole("switch", { name: "API for programs" });
  await expect(apiSwitch).toBeChecked();
  expect((await listDiagrams(request, apiToken)).status()).toBe(200);

  await apiSwitch.uncheck();
  await saveSettings(page);
  await page.reload();
  await expect(apiSwitch).not.toBeChecked();
  const refused = await listDiagrams(request, apiToken);
  expect(refused.status()).toBe(403);
  expect(await refused.json()).toMatchObject({ error: { code: "api_closed" } });

  await apiSwitch.check();
  await saveSettings(page);
  await page.reload();
  await expect(apiSwitch).toBeChecked();
  expect((await listDiagrams(request, apiToken)).status()).toBe(200);
});
