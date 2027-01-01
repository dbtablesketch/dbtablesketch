// Opens a published site, agrees, works on a diagram of made-up words and prints everything that
// went to Google. Fails on those words, on a diagram's id, and on an address, a title or a referrer
// that is not from the fixed lists (WS-11.4), whoever added it: our tags or Google's own events.
import { expect, test } from "@playwright/test";

import {
  analyticsProblems,
  describeEvent,
  eventsOf,
  isGoogleRequest,
  type SentRequest,
} from "../../../../scripts/analytics-requests";
import { waitForCanvas } from "../e2e/canvas-diagrams";
import { createEmptyDiagram, renameDiagram, saveInBrowser } from "../e2e/diagram-files";
import { firstVisitAnswered } from "../e2e/first-visit-answered";
import { choosePastedText, importReading } from "../e2e/import-dialog-pages";

const givenAddress = process.env.ANALYTICS_SITE_URL;

const diagramWords = ["Zebrafish", "Wombat", "quokka", "narwhal", "4217421", "axolotl", "meerkat"];

test("the site sends Google nothing but names from the fixed lists", async ({ context, page }) => {
  expect(givenAddress, "Set ANALYTICS_SITE_URL to the site's address").toBeTruthy();
  // With a slash at its end, so that `app/` is below it.
  const siteAddress = givenAddress!.replace(/\/*$/, "/");
  const sentRequests: SentRequest[] = [];
  context.on("request", (request) => {
    if (isGoogleRequest(request.url())) {
      sentRequests.push({
        address: request.url(),
        headers: request.headers(),
        body: request.postData() ?? "",
      });
    }
  });
  const sentEvents = () => sentRequests.flatMap(eventsOf);
  const sentNames = () =>
    sentEvents().map(({ name, pageTitle, ownValues }) =>
      name === "action_counted" ? ownValues.action_name : `${name}: ${pageTitle}`,
    );

  // The question about where diagrams are saved (PG-11.4) is answered, at the root and at /next/.
  await context.addInitScript(({ name, value }) => {
    localStorage.setItem(name, value);
    localStorage.setItem(`next-${name}`, value);
  }, firstVisitAnswered);

  try {
    await page.goto(`${siteAddress}?customer=meerkat#meerkat`);
    const question = page.getByRole("region", { name: "Counting visits" });
    await expect(question).toBeVisible({ timeout: 30_000 });
    expect(sentRequests, "requests to Google before an answer").toEqual([]);
    expect(await context.cookies()).toEqual([]);
    await question.getByRole("button", { name: "Accept", exact: true }).click();
    // Google Analytics waits a few seconds to send events together.
    await expect.poll(sentNames, { timeout: 30_000 }).toContain("page_view: home");

    const listAddress = `${siteAddress}app/`;
    const diagramId = await createEmptyDiagram(page, {
      listAddress,
      diagramName: "Zebrafish plans",
    });
    await importReading(
      await choosePastedText(
        page,
        "CREATE TABLE quokka_wages (id bigint PRIMARY KEY, narwhal numeric DEFAULT 4217421);\n" +
          "COMMENT ON TABLE quokka_wages IS 'Axolotl only';",
      ),
    );
    await renameDiagram(page, "Wombat takeover");
    await saveInBrowser(page);
    await expect.poll(sentNames, { timeout: 30_000 }).toContain("page_view: diagram editor");
    await expect.poll(sentNames, { timeout: 30_000 }).toContain("diagram created");
    await expect.poll(sentNames, { timeout: 30_000 }).toContain("diagram saved");

    // The diagram's own address, as a bookmark has it, and from there to a page of the same app, so
    // that the address with the id becomes the browser's referrer.
    await page.goto(`${listAddress}d/${diagramId}?customer=meerkat`);
    await waitForCanvas(page);
    await page.waitForTimeout(8_000);
    await page.evaluate((address) => {
      location.href = address;
    }, `${listAddress}tools/sql-formatter?customer=meerkat`);
    await expect.poll(sentNames, { timeout: 30_000 }).toContain("page_view: tools: sql formatter");
    // Google's own events, such as user_engagement, are sent when a page is left.
    await page.goto("about:blank");
    await page.waitForTimeout(3_000);

    expect(analyticsProblems(sentRequests, [...diagramWords, diagramId])).toEqual([]);
  } finally {
    console.log(`\n${sentRequests.length} requests to Google from ${siteAddress}`);
    for (const sentRequest of sentRequests) {
      const { origin, pathname } = new URL(sentRequest.address);
      console.log(`- ${origin}${pathname}  Referer: ${sentRequest.headers.referer ?? "none"}`);
      for (const event of eventsOf(sentRequest)) {
        console.log(`    ${describeEvent(event)}`);
      }
    }
  }
});
