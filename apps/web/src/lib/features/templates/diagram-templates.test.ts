// The list of templates agrees with their files (TP-01). Every test goes over the whole list, so a
// new entry is tested without a new test.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { readDiagramFile, writeDiagramFile } from "@dbtablesketch/file-format";
import { describe, expect, test } from "vitest";

import { columnRowHeight, tableHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";

import { diagramTemplates } from "./diagram-templates.ts";
import { issuesOfTemplate, readTemplate } from "./template-test-steps.ts";

/** A table, note or group on the canvas; `groupId` is the group it is a member of. */
type PlacedBox = {
  name: string;
  groupId: string | null;
  left: number;
  top: number;
  right: number;
  bottom: number;
};

function placedBox(
  name: string,
  groupId: string | null,
  place: { x: number; y: number; width: number; height: number } | undefined,
): PlacedBox {
  if (!place) {
    throw new Error(`${name} has no place in the file`);
  }
  return {
    name,
    groupId,
    left: place.x,
    top: place.y,
    right: place.x + place.width,
    bottom: place.y + place.height,
  };
}

function isOn(first: PlacedBox, second: PlacedBox): boolean {
  return (
    first.left < second.right &&
    first.right > second.left &&
    first.top < second.bottom &&
    first.bottom > second.top
  );
}

function isInside(inner: PlacedBox, outer: PlacedBox): boolean {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

/** The tables and notes by name, and each group's box by the group's id. */
function placedBoxes({ schema, layout }: Diagram) {
  const tables = schema.tables.map((table) => {
    const place = layout.tables[table.id];
    const rowCount = place?.collapsed ? 0 : table.columns.length;
    return placedBox(
      `table ${table.name}`,
      table.group_id,
      place && { ...place, height: tableHeaderHeight + rowCount * columnRowHeight },
    );
  });
  const notes = schema.notes.map((note) =>
    placedBox(`note ${note.content.slice(0, 30)}`, note.group_id, layout.notes[note.id]),
  );
  const groups = new Map(
    schema.groups.map((group) => [
      group.id,
      placedBox(`group ${group.name}`, null, layout.groups[group.id]),
    ]),
  );
  return { tablesAndNotes: [...tables, ...notes], groups };
}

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

  test("TP-01.2 autosave is on in it, as in any new diagram (DM-03.4)", async () => {
    expect((await readTemplate(template)).settings.autosave_seconds).toBe(20);
  });

  test("TP-01.5 it passes the file format's reader and opens in the core, and Issues has no error", async () => {
    await expect(readTemplate(template)).resolves.toMatchObject({ format: "dbtablesketch" });
    expect((await issuesOfTemplate(template)).errors).toEqual([]);
  });

  test("TP-01.5 no two of its tables, notes or groups lie on each other", async () => {
    const { tablesAndNotes, groups } = placedBoxes(await readTemplate(template));
    const overlaps: string[] = [];
    const listOverlaps = (boxes: PlacedBox[]) => {
      for (const [position, first] of boxes.entries()) {
        for (const second of boxes.slice(position + 1)) {
          if (isOn(first, second)) {
            overlaps.push(`${first.name} and ${second.name}`);
          }
        }
      }
    };

    listOverlaps(tablesAndNotes);
    listOverlaps([...groups.values()]);
    for (const [groupId, group] of groups) {
      for (const box of tablesAndNotes) {
        if (box.groupId === groupId ? !isInside(box, group) : isOn(box, group)) {
          overlaps.push(`${box.name} and ${group.name}`);
        }
      }
    }

    expect(overlaps).toEqual([]);
  });
});

test("TP-01.5 only Online shop has warnings, which are there on purpose (TP-01.4)", async () => {
  const templatesWithWarnings: string[] = [];
  for (const template of diagramTemplates) {
    if ((await issuesOfTemplate(template)).warnings.length > 0) {
      templatesWithWarnings.push(template.id);
    }
  }

  expect(templatesWithWarnings).toEqual(["online-shop"]);
});

test("every template has an id of its own", () => {
  const ids = diagramTemplates.map(({ id }) => id);

  expect(new Set(ids).size).toBe(ids.length);
});
