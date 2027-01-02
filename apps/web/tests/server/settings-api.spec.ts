// The admin's switch for the API for programs on /settings/instance (AP-10.8) and its limit (AP-10.3),
// against the real binary with a token made through the API.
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

test("AP-10.3 the admin limits the requests of a minute, and takes the limit off", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const apiToken = await makeApiToken(request);
  await signInPage(page, admin);
  await openInstanceSettings(page);

  const limitField = page.getByRole("textbox", { name: "API requests per minute" });
  const limitProblem = page.locator('[data-field-error="api_requests_per_minute"]');
  await expect(limitField).toHaveValue("");
  const unlimited = await listDiagrams(request, apiToken);
  expect(unlimited.status()).toBe(200);
  expect(unlimited.headers()).not.toHaveProperty("x-ratelimit-limit");

  // The page itself refuses the first, the server the others.
  for (const refused of ["many", "0", "100001"]) {
    await limitField.fill(refused);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(limitProblem).toHaveText(
      "Give a whole number from 1 to 100000, or nothing for no limit.",
    );
    await limitField.fill("");
  }

  await limitField.fill("1000");
  await saveSettings(page);
  await expect(limitProblem).toHaveCount(0);
  await page.reload();
  await expect(limitField).toHaveValue("1000");
  const limited = await listDiagrams(request, apiToken);
  expect(limited.status()).toBe(200);
  expect(limited.headers()).toMatchObject({
    "x-ratelimit-limit": "1000",
    "x-ratelimit-remaining": "999",
  });

  await limitField.fill("");
  await saveSettings(page);
  await page.reload();
  await expect(limitField).toHaveValue("");
  const unlimitedAgain = await listDiagrams(request, apiToken);
  expect(unlimitedAgain.headers()).not.toHaveProperty("x-ratelimit-limit");
});
