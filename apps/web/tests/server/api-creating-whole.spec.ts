// The whole way of a diagram made by a program (AP-06) against the real binary: a token from the page, the
// example of the API's own description sent with it, the diagram in the editor, and the same request once
// more. No assertion prints the token.
import { boxOf } from "../e2e/canvas-behavior-pages";
import {
  expectRelationshipsInStatusBar,
  expectTablesInStatusBar,
  tableNamed,
} from "../e2e/import-dialog-pages";
import { admin, setUpThroughApi } from "./account-steps";
import { makeToken, sendNewDiagram } from "./api-token-steps";
import { expectCardNames } from "./dashboard-pages";
import { expect, test } from "./server-fixture";

/** What the test reads of the API's description. */
type CreateDescription = {
  paths: {
    "/v1/diagrams": {
      post: {
        parameters: { name: string; example: string }[];
        requestBody: {
          content: {
            "application/json": { examples: { ddl: { value: { name: string; ddl: string } } } };
          };
        };
      };
    };
  };
};

type CreatedDiagram = { data: { id: string; skipped: { line: number; message: string }[] } };

test("AP-06.1 AP-06.4 AP-06.6 a program sends the description's SQL and the diagram opens in the editor, made once", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  await page.goto("/settings/tokens");
  const tokenText = await makeToken(
    page,
    "Nightly import",
    admin.password,
    "Personal",
    "Read and write",
  );

  const description = await page.request.get("/v1/openapi.json");
  expect(description.status()).toBe(200);
  const { post } = ((await description.json()) as CreateDescription).paths["/v1/diagrams"];
  const newDiagram = post.requestBody.content["application/json"].examples.ddl.value;
  const idempotencyKey = post.parameters.find(({ name }) => name === "Idempotency-Key")!.example;

  const first = await sendNewDiagram(server.origin, tokenText, newDiagram, idempotencyKey);
  expect(first.status).toBe(201);
  const { id: diagramId, skipped } = (first.body as CreatedDiagram).data;
  expect(first.location).toBe(`/v1/diagrams/${diagramId}`);
  expect(skipped).toHaveLength(1);

  await page.goto(`/d/${diagramId}`);
  await expect(page.getByTestId("editor-title")).toHaveText(newDiagram.name);
  await expectTablesInStatusBar(page, 2);
  await expectRelationshipsInStatusBar(page, 1);
  await page.keyboard.press("Shift+1");
  await expect(tableNamed(page, "customers")).toBeVisible();
  await expect(tableNamed(page, "orders")).toBeVisible();
  // The table that is pointed at stands left of the other one, as after an import in the app.
  await expect
    .poll(async () => {
      const customers = await boxOf(tableNamed(page, "customers"));
      const orders = await boxOf(tableNamed(page, "orders"));
      return customers.x + customers.width < orders.x;
    })
    .toBe(true);

  const again = await sendNewDiagram(server.origin, tokenText, newDiagram, idempotencyKey);
  expect(again.status).toBe(201);
  expect(again.location).toBe(first.location);

  await page.goto("/");
  await expectCardNames(page, [newDiagram.name]);
});
