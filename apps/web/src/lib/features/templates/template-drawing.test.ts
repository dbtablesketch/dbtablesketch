// The drawings on the templates' cards are those of the documents (TP-01.1, D6 of the
// start-page-templates plan). After a change of a template: `bun run build:template-drawings`.
import { describe, expect, test } from "vitest";

import { tableHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";

import { diagramTemplates } from "./diagram-templates.ts";
import { drawingOfDiagram, readDrawnBox } from "./template-drawing.ts";
import drawings from "./template-drawings.json";
import { readTemplate, templateWithId } from "./template-test-steps.ts";

describe("the drawings of the templates", () => {
  test("TP-01.1 there is one for each template and no other", () => {
    expect(Object.keys(drawings).sort()).toEqual(diagramTemplates.map(({ id }) => id).sort());
  });

  test.each(diagramTemplates.map((template) => [template.name, template] as const))(
    "TP-01.1 the drawing of %s has the places and colors of its document",
    async (_name, template) => {
      const drawing = drawings[template.id as keyof typeof drawings];

      expect(drawing).toEqual(drawingOfDiagram(await readTemplate(template)));
      expect(drawing.tables).toHaveLength(template.tableCount);
    },
  );

  test("TP-01.1 a collapsed table is drawn as its header alone", async () => {
    const shop = await readTemplate(templateWithId("online-shop"));
    const suppliersIndex = shop.schema.tables.findIndex(({ name }) => name === "suppliers");

    const box = readDrawnBox(drawings["online-shop"].tables[suppliersIndex] ?? "");

    expect(box.height).toBe(tableHeaderHeight);
  });
});
