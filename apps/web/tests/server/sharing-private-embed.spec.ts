// Share > Embed of a private diagram on the server build, against the real binary (SH-05.1): its HTML
// in another site's page, for everybody with access, and the change to a public diagram and back.
// The page the HTML frames has its own tests in private-embed.spec.ts.
import {
  checkSnippetIsCopied,
  embedDialog,
  expectEmbed,
  htmlField,
  openEmbedDialog,
  openPrivateEmbedDialog,
  privateEmbedDialog,
} from "../e2e/embed-pages";
import { chooseDocsInEmbedDialog } from "../e2e/docs-public-pages";
import {
  accessChoice,
  accessDialog,
  allowClipboard,
  openManageAccess,
  shareButton,
  shownLink,
} from "../e2e/manage-access-pages";
import { expectFrameMessage, openConnectWindow, signInTitle } from "../e2e/private-embed-pages";
import { shareShopWithMember } from "./access-steps";
import { onlineShopId, openOnlineShop, openOnlineShopFromServer } from "./diagram-steps";
import { startSiteWithHtml } from "./embedding-site";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const privateSnippet = (origin: string) =>
  `<iframe src="${origin}/embed/d/${onlineShopId}" title="Online shop" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>`;

test("SH-05.1 the HTML of a private diagram opens it in another site's page", async ({
  page,
  server,
}) => {
  await allowClipboard(page);
  await openOnlineShopFromServer(page);
  const preview = await openPrivateEmbedDialog(page);
  expect(preview.url()).toBe(`${server.origin}/embed/d/${onlineShopId}`);
  // Compared with what the clipboard has.
  const snippet = privateSnippet(server.origin);
  await checkSnippetIsCopied(page, snippet, privateEmbedDialog(page));
  await page.keyboard.press("Escape");
  await expect(privateEmbedDialog(page)).toHaveCount(0);
  await expect(shareButton(page)).toBeFocused();

  const site = await startSiteWithHtml(snippet);
  try {
    const sitePage = await page.context().newPage();
    await sitePage.goto(site.origin);
    const frame = await (
      await sitePage.locator('iframe[title="Online shop"]').elementHandle()
    )?.contentFrame();
    if (!frame) {
      throw new Error("The other site's page has no frame");
    }
    await expectFrameMessage(frame, signInTitle);
    const connectWindow = await openConnectWindow(sitePage, frame);
    await expect.poll(() => connectWindow.isClosed()).toBe(true);
    await expectEmbed(frame, "Online shop");
  } finally {
    await site.close();
  }
});

test("SH-05.1 somebody who may only view a private diagram finds its embed, and its preview shows it", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "view");
  await openOnlineShop(page);
  const preview = await openPrivateEmbedDialog(page);
  await expect(htmlField(privateEmbedDialog(page))).toHaveValue(privateSnippet(server.origin));
  const connectWindow = await openConnectWindow(page, preview);
  await expect.poll(() => connectWindow.isClosed()).toBe(true);
  await expectEmbed(preview, "Online shop");
});

test("SH-05.1 Embed follows the diagram from private to public and back", async ({
  page,
  server,
}) => {
  await openOnlineShopFromServer(page);
  await openPrivateEmbedDialog(page);
  await page.keyboard.press("Escape");
  await expect(privateEmbedDialog(page)).toHaveCount(0);

  await openManageAccess(page);
  await accessChoice(page, "Public").check();
  const link = await shownLink(page);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  await openEmbedDialog(page, "Online shop");
  const publicAddress = link.replace("/s/", "/embed/");
  await expect(htmlField(embedDialog(page))).toHaveValue(
    privateSnippet(server.origin).replace(
      `${server.origin}/embed/d/${onlineShopId}`,
      publicAddress,
    ),
  );
  await chooseDocsInEmbedDialog(page);
  await page.keyboard.press("Escape");
  await expect(embedDialog(page)).toHaveCount(0);

  await openManageAccess(page);
  await accessChoice(page, "Private").check();
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  // Docs was chosen before, which a private diagram's embed does not have.
  await openPrivateEmbedDialog(page);
  await expect(htmlField(privateEmbedDialog(page))).toHaveValue(privateSnippet(server.origin));
});
