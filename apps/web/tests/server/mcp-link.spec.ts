// The links that `visualize_schema` of `/mcp` makes (MC-02.1), against the real binary: each opens in a
// browser as the tables, columns and relationships that were sent, and the setting that lets programs ask
// for one without a token (MC-02.5). No assertion prints a token.
import type { Page } from "@playwright/test";

import { showView, wholeCode } from "../e2e/code-mode-pages";
import { linkChanges, linkDbml, linkMarker, linkSql } from "../e2e/diagram-links-pages";
import {
  expectRelationshipsInStatusBar,
  expectTablesInStatusBar,
  tableNamed,
} from "../e2e/import-dialog-pages";
import { admin, openInstanceSettings, setUpThroughApi, signInPage } from "./account-steps";
import { makeToken } from "./api-token-steps";
import { expect, test } from "./server-fixture";

const revision = "2025-11-25";

type ToolAnswer = { status: number; text: string };

/** Calls the tool as an agent's program does; the cookie of the page is not sent. */
async function visualizeSchema(
  origin: string,
  schema: Record<string, unknown>,
  tokenText: string | null,
): Promise<ToolAnswer> {
  const answer = await fetch(`${origin}/mcp`, {
    method: "POST",
    headers: {
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
      "MCP-Protocol-Version": revision,
      ...(tokenText === null ? {} : { Authorization: `Bearer ${tokenText}` }),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "visualize_schema", arguments: schema },
    }),
  });
  const body = (await answer.json()) as { result?: { content: { text: string }[] } };
  return { status: answer.status, text: body.result?.content[0]?.text ?? "" };
}

/** The link of an answer; the server has no public address here, so it is a path. */
function linkOf({ status, text }: ToolAnswer): string {
  expect(status).toBe(200);
  const link = /^- link: (\S+)$/m.exec(text)?.[1];
  expect(link).toMatch(/^\/\?driver=/);
  return link!;
}

async function expectBothTables(page: Page) {
  await expectTablesInStatusBar(page, 2);
  await expectRelationshipsInStatusBar(page, 1);
  await page.keyboard.press("Shift+1");
  await expect(tableNamed(page, linkMarker)).toBeVisible();
  await expect(tableNamed(page, "posts")).toBeVisible();
}

for (const { kind, schema, dialectName, columnNames } of [
  {
    kind: "SQL",
    schema: { ddl: linkSql },
    dialectName: "PostgreSQL",
    columnNames: ["id", "profile", "user_id"],
  },
  {
    kind: "DBML",
    schema: { dbml: linkDbml, dialect: "mariadb" },
    dialectName: "MariaDB",
    columnNames: ["id", "user_id"],
  },
  {
    kind: "a patch",
    schema: { patch: JSON.parse(linkChanges) as unknown, dialect: "sqlite" },
    dialectName: "SQLite",
    columnNames: ["id", "user_id"],
  },
]) {
  test(`MC-02.1 the link made of ${kind} opens as its tables, columns and relationships`, async ({
    page,
    server,
  }) => {
    await setUpThroughApi(page.request);
    await page.goto("/settings/tokens");
    const tokenText = await makeToken(page, "Example agent", admin.password);
    const answer = await visualizeSchema(server.origin, schema, tokenText);
    expect(answer.text).toContain(`2 tables for ${dialectName}`);

    await page.goto(linkOf(answer));
    await expectBothTables(page);
    await expect(
      page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` }),
    ).toBeVisible();
    await showView(page, "Code");
    for (const columnName of columnNames) {
      // The editor draws only the lines that are in view.
      await expect.poll(() => wholeCode(page)).toContain(columnName);
    }
    const stored = await page.request.get("/api/diagrams");
    expect(await stored.json()).toEqual([]);
  });
}

test("MC-02.5 the admin lets programs make links without a token, and takes it back", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  const schema = { ddl: linkSql };
  expect((await visualizeSchema(server.origin, schema, null)).status).toBe(401);

  await openInstanceSettings(page);
  const anonymousSwitch = page.getByRole("switch", { name: "Diagram links without a token" });
  await expect(anonymousSwitch).not.toBeChecked();
  await expect(page.getByText("Strangers can then use this server's time for that.")).toBeVisible();
  await anonymousSwitch.check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("settings-saved")).toHaveText("Settings saved.");
  const link = linkOf(await visualizeSchema(server.origin, schema, null));

  await anonymousSwitch.uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("settings-saved")).toHaveText("Settings saved.");
  expect((await visualizeSchema(server.origin, schema, null)).status).toBe(401);

  await page.goto(link);
  await expectBothTables(page);
});
