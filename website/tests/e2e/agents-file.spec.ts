// The file for agents (AL-02) on the built site: what an agent reads there gives links that the
// site's own app opens.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, type APIRequestContext, type Page } from "@playwright/test";

import { basePath, siteOrigin } from "../../playwright.config";
import { exampleSchemaFile } from "../../lib/agents/example-schema-file";
import { test } from "./checkout-site";

const publishedSite = "https://shibbir.me/dbtablesketch/";

async function readAgentsFile(request: APIRequestContext, checkoutPath: string): Promise<string> {
  const response = await request.get(`${checkoutPath}/agents.md`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/markdown");
  return response.text();
}

/** An address of the published site on the site that is tested. */
const onTestedSite = (address: string) =>
  address.replace(publishedSite, `${siteOrigin}${basePath}/`);

/** Opens a link and waits until the editor shows its tables. */
async function expectOpens(page: Page, checkoutPath: string, link: string, tables: number) {
  await page.goto(`${checkoutPath}/`);
  await page.goto(onTestedSite(link));
  await expect(page).toHaveURL(new RegExp(`${checkoutPath}/app/d/[^/?#]+$`));
  await expect(page.getByTestId("status-bar")).toContainText(new RegExp(`(^|\\D)${tables} tables`));
}

test("AL-02.1 every address of the site in /agents.md answers", async ({
  checkoutPath,
  request,
}) => {
  const agentsText = await readAgentsFile(request, checkoutPath);
  expect(agentsText.length).toBeLessThanOrEqual(10_000);
  const addresses = [...agentsText.matchAll(/<(https:\/\/[^>]+)>/g)]
    .map(([, address = ""]) => address)
    .filter((address) => address.startsWith(publishedSite));
  expect(addresses.map(onTestedSite)).toContain(
    `${siteOrigin}${checkoutPath}/schema-patch-contract.json`,
  );
  for (const address of addresses) {
    expect((await request.get(onTestedSite(address))).status(), address).toBe(200);
  }
});

for (const { key, tables } of [
  { key: "ddl", tables: 2 },
  { key: "dbml", tables: 2 },
  { key: "gh", tables: 4 },
  { key: "patch", tables: 2 },
]) {
  test(`AL-02.1 AL-02.4 the example of a #${key}= link in /agents.md opens in the app`, async ({
    checkoutPath,
    page,
    request,
  }) => {
    const askedOfGithub: string[] = [];
    await page.route("https://raw.githubusercontent.com/**", async (route) => {
      askedOfGithub.push(new URL(route.request().url()).pathname);
      await route.fulfill({
        contentType: "text/plain",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: readFileSync(join(import.meta.dirname, "../../..", exampleSchemaFile), "utf8"),
      });
    });
    const links = (await readAgentsFile(request, checkoutPath))
      .split("\n")
      .filter((line) => line.startsWith(publishedSite) && line.includes(`#${key}=`))
      .filter((line) => !line.endsWith("<encoded text>"));
    expect(links).toHaveLength(1);
    await expectOpens(page, checkoutPath, links[0]!, tables);
    await expect(
      page.getByRole("button", { name: "Dialect: PostgreSQL. Change the dialect" }),
    ).toBeVisible();
    expect(askedOfGithub).toEqual(
      key === "gh" ? [`/shibbirweb/dbtablesketch/develop/${exampleSchemaFile}`] : [],
    );
  });
}

test("AL-02.1 the app knows every `driver` value in /agents.md", async ({
  checkoutPath,
  page,
  request,
}) => {
  const agentsText = await readAgentsFile(request, checkoutPath);
  const drivers = [...agentsText.matchAll(/^- ([^:`]+): `(\w+)`$/gm)];
  expect(drivers).toHaveLength(5);
  for (const [, dialectName = "", driver = ""] of drivers) {
    await page.goto(`${checkoutPath}/app/?driver=${driver}`);
    await expect(
      page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` }),
    ).toBeVisible();
  }
});
