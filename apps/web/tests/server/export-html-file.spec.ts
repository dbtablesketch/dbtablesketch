// A diagram's HTML file from the server build, against the real binary: it opens the website's app and
// not the server, which whoever gets the file may not reach (EX-14.3).
import { downloadBytes, openExportWithFormat } from "../e2e/export-images-pages";
import { openOnlineShopFromServer } from "./diagram-steps";
import { expect, test } from "./server-fixture";

test("EX-14.3 on a server the HTML file opens the website's app, and never names the server", async ({
  page,
  server,
}) => {
  await openOnlineShopFromServer(page);
  const dialog = await openExportWithFormat(page, "HTML file");
  const address = await dialog.locator("[data-export-html-address]").textContent();
  expect(address).toMatch(/^https:\/\/shibbir\.me\/dbtablesketch\/(next\/)?app\/$/);
  const html = (await downloadBytes(page, dialog)).toString("utf8");
  expect(html).toContain(`<a href="${address}" data-takes-diagram=`);
  expect(html).not.toContain(new URL(server.origin).host);
});
