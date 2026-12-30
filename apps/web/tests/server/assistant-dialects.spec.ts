// A whole schema that the assistant suggests, applied in each dialect as one undo step (AI-03.1), against
// the real binary and a provider inside the test. What it suggests and what the document has then is in
// packages/core-protocol/fixtures/assistant/.
import { readFileSync } from "node:fs";

import type { Dialect, Operation, SchemaSection } from "@dbtablesketch/core-protocol";
import type { Page } from "@playwright/test";

import { applyChanges, changeReview, expectReview } from "../e2e/change-review-pages";
import { setUpThroughApi } from "./account-steps";
import {
  askAssistant,
  lastAnswer,
  openAgreedAssistant,
  setAssistant,
  suggest,
  suggestionReviewTitle,
  viewChanges,
} from "./assistant-steps";
import { storedDocument } from "./diagram-steps";
import { startFakeAssistantProvider, type ModelTurn } from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const dialects: readonly Dialect[] = ["mysql", "mariadb", "postgresql", "sqlserver", "sqlite"];

function readFixture(path: string): unknown {
  return JSON.parse(readFileSync(new URL(`../../../../packages/${path}`, import.meta.url), "utf8"));
}

/** Every id the server gave, with the one the fixture has at the same place. */
function givenIds(written: unknown, given: unknown): [given: string, written: string][] {
  if (typeof written === "string") {
    return typeof given === "string" && written.startsWith("new_") ? [[given, written]] : [];
  }
  if (typeof written !== "object" || written === null || typeof given !== "object" || !given) {
    return [];
  }
  const givenFields = given as Record<string, unknown>;
  return Object.entries(written).flatMap(([field, value]) => givenIds(value, givenFields[field]));
}

/** The stored schema with the fixture's ids. */
async function storedSchema(page: Page, diagramId: string, like: SchemaSection): Promise<unknown> {
  const { schema } = (await storedDocument(page, diagramId)).document;
  let text = JSON.stringify(schema);
  for (const [given, written] of givenIds(like, schema)) {
    text = text.replaceAll(given, written);
  }
  return JSON.parse(text);
}

for (const dialect of dialects) {
  test(`AI-03.1 a whole schema becomes one suggestion and one undo step on ${dialect}`, async ({
    page,
  }) => {
    const clinic = readFixture(`core-protocol/fixtures/assistant/clinic.${dialect}.json`) as {
      ops: Operation[];
      schema: SchemaSection;
    };
    const emptyFile = readFixture("file-format/fixtures/valid/empty.dbts.json") as {
      settings: object;
      schema: SchemaSection;
    };
    const emptyDiagram = {
      ...emptyFile,
      settings: { ...emptyFile.settings, autosave_seconds: 20 },
      dialect,
      name: "Clinic",
    };
    const turns: ModelTurn[] = [suggest(clinic.ops), { text: "Two questions are in the notes." }];
    const provider = await startFakeAssistantProvider(
      "openai_compatible",
      () => turns.shift() ?? { text: "Nothing more." },
    );
    try {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await setUpThroughApi(page.request);
      await setAssistant(page.request, provider);
      const created = await page.request.post("/api/diagrams", { data: emptyDiagram });
      expect(created.status()).toBe(201);
      const { id: diagramId } = (await created.json()) as { id: string };
      await page.goto(`/d/${diagramId}`);
      await expect(page.getByTestId("editor-title")).toHaveText("Clinic");
      await openAgreedAssistant(page);

      await askAssistant(page, "I run a clinic with patients, visits and treatments.");
      await expect(lastAnswer(page).locator("[data-suggestion-counts]")).toContainText(
        /^4 tables added, .*3 relationships added, .*1 group added, 2 notes added/,
      );
      await viewChanges(page).click();
      await expectReview(page, suggestionReviewTitle);
      await applyChanges(page).click();
      await expect(changeReview(page)).toHaveCount(0);
      await expect.poll(() => storedSchema(page, diagramId, clinic.schema)).toEqual(clinic.schema);

      await page.keyboard.press("ControlOrMeta+z");
      await expect(lastAnswer(page)).toContainText("Undone:");
      await expect
        .poll(async () => (await storedDocument(page, diagramId)).document.schema)
        .toEqual(emptyDiagram.schema);
    } finally {
      await provider.close();
    }
  });
}
