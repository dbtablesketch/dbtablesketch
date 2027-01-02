// The diagram's PDF is written in the browser on the server build too (EX-15.5): the server's content
// security policy lets its worker and its fonts in.
import { checkFirstDiagramPdf } from "../e2e/export-diagram-pdf-pages";
import { openOnlineShopFromServer } from "./diagram-steps";
import { test } from "./server-fixture";

test("EX-15.5 the PDF's writer and fonts load with the first PDF, from the server itself", async ({
  page,
}) => {
  await checkFirstDiagramPdf(page, () => openOnlineShopFromServer(page));
});
