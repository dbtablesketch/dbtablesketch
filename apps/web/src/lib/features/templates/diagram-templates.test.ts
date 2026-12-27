// The list of templates agrees with their files (TP-01). Every test goes over the whole list, so a
// new entry is tested without a new test.
import { readDiagramFile, writeDiagramFile } from "@dbtablesketch/file-format";
import { describe, expect, test } from "vitest";

import { diagramTemplates } from "./diagram-templates.ts";

describe.each(diagramTemplates)("the template $id", (template) => {
  test("its card says what its file has", async () => {
    const read = readDiagramFile(await template.loadDocument());

    expect(read).toMatchObject({
      ok: true,
      diagram: { name: template.name, dialect: template.dialect },
    });
    expect(read.ok && read.diagram.schema.tables).toHaveLength(template.tableCount);
  });

  test("its file is what the app itself writes, in the current format version", async () => {
    const text = await template.loadDocument();
    const read = readDiagramFile(text);

    expect(read.ok && writeDiagramFile(read.diagram)).toBe(text);
  });
});

test("every template has an id of its own", () => {
  const ids = diagramTemplates.map(({ id }) => id);

  expect(new Set(ids).size).toBe(ids.length);
});
