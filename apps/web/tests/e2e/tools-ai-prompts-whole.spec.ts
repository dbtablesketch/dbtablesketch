// The whole way of a prompt for an AI chat (AL-01) on the static build: a person copies it, a chat
// follows it, here by the prompts' own encoder, and the person opens the link and saves.
import { expect, test } from "@playwright/test";

import { encodeLinkText } from "../../../../packages/core-protocol/src/link-prompts/link-rules";
import { basePath } from "../../playwright.config";
import { readClipboardText } from "./clipboard-steps";
import { saveInBrowser } from "./diagram-files";
import { readBrowserStorageText } from "./diagram-links-pages";
import { expectRelationshipsInStatusBar, expectTablesInStatusBar } from "./import-dialog-pages";
import { choosePrompt, copyPromptButton } from "./tools-ai-prompts-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const editorAddress = new RegExp(`${basePath}/d/[^/?#]+$`);

/** What the chat designs: another schema than the prompts' example. */
const clinicSql = [
  "CREATE TABLE doctors (id bigint PRIMARY KEY, full_name varchar(80) NOT NULL);",
  "CREATE TABLE patients (id bigint PRIMARY KEY, born_on date);",
  "CREATE TABLE visits (id bigint PRIMARY KEY, doctor_id bigint REFERENCES doctors (id), patient_id bigint REFERENCES patients (id));",
].join("\n");

const column = (id: string, name: string) => ({
  id,
  name,
  type: { name: "bigint", params: [], array_dims: 0 },
});
const clinicPatch = JSON.stringify({
  version: 1,
  ops: [
    { op: "table.add", table: { id: "t1", name: "doctors", columns: [column("c1", "id")] } },
    { op: "table.add", table: { id: "t2", name: "patients", columns: [column("c2", "id")] } },
    {
      op: "table.add",
      table: {
        id: "t3",
        name: "visits",
        columns: [column("c3", "doctor_id"), column("c4", "patient_id")],
      },
    },
    ...[
      { id: "r1", column_id: "c3", table_id: "t1", key_id: "c1" },
      { id: "r2", column_id: "c4", table_id: "t2", key_id: "c2" },
    ].map(({ id, column_id, table_id, key_id }) => ({
      op: "relationship.add",
      relationship: {
        id,
        kind: "many_to_one",
        from: { table_id: "t3", column_ids: [column_id] },
        to: { table_id, column_ids: [key_id] },
      },
    })),
  ],
});

for (const { kind, text } of [
  { kind: "SQL", text: clinicSql },
  { kind: "JSON", text: clinicPatch },
] as const) {
  test(`AL-01.1 AL-01.3 AL-01.5 a copied prompt for ${kind}, followed, gives a link whose diagram is kept by Save`, async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(`${basePath}/tools/ai-prompts`);
    await choosePrompt(page, kind, "PostgreSQL");
    await copyPromptButton(page).click();
    await expect(copyPromptButton(page)).toHaveText("Copied");
    const prompt = await readClipboardText(page);

    // Step 2 of the prompt: the encoded text directly behind the address in the line of its own.
    const linkStart = /^\S+#(?:ddl|patch)=$/m.exec(prompt)?.[0] ?? "";
    expect(linkStart).not.toBe("");
    await page.goto(linkStart + encodeLinkText(text));

    await expect(page).toHaveURL(editorAddress);
    await expectTablesInStatusBar(page, 3);
    await expectRelationshipsInStatusBar(page, 2);
    expect(await readBrowserStorageText(page)).not.toContain("patients");

    await saveInBrowser(page);
    expect(await readBrowserStorageText(page)).toContain("patients");
    await page.reload();
    await expectTablesInStatusBar(page, 3);
    await expectRelationshipsInStatusBar(page, 2);
  });
}
