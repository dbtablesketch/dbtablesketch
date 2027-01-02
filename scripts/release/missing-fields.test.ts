import { describe, expect, test } from "bun:test";

import { diagramChangesOnPurpose, missingFields } from "./missing-fields";

const savedDiagram = {
  format_version: 5,
  settings: { autosave_seconds: null, dialect: "mysql" },
  schema: {
    tables: [
      { id: "users", name: "users", params: [10, 2] },
      { id: "posts", name: "posts", params: [] },
    ],
  },
  layout: { tables: { users: { x: 0, y: 40 } } },
};

function changedCopy(change: (diagram: typeof savedDiagram) => void): typeof savedDiagram {
  const copy = structuredClone(savedDiagram);
  change(copy);
  return copy;
}

describe("DR-08.3 what an upgrade lost", () => {
  test("DR-08.3 an equal document and one with new fields lose nothing", () => {
    expect(missingFields(savedDiagram, structuredClone(savedDiagram))).toEqual([]);
    const withNewFields = {
      ...structuredClone(savedDiagram),
      dbml_text: null,
      settings: { ...savedDiagram.settings, code_relationships: "separate" },
    };
    expect(missingFields(savedDiagram, withNewFields)).toEqual([]);
  });

  test("DR-08.3 a value that is gone or different is named by its path, without the value", () => {
    const withoutLayout: Partial<typeof savedDiagram> = structuredClone(savedDiagram);
    delete withoutLayout.layout;
    expect(missingFields(savedDiagram, withoutLayout)).toEqual(["/layout: gone"]);
    const moved = changedCopy((diagram) => {
      diagram.layout.tables.users.y = 41;
    });
    expect(missingFields(savedDiagram, moved)).toEqual(["/layout/tables/users/y: different"]);
    expect(missingFields({ note: null }, {})).toEqual(["/note: gone"]);
    expect(missingFields({ note: null }, { note: "" })).toEqual(["/note: different"]);
    expect(missingFields({ size: 0 }, { size: "0" })).toEqual(["/size: different"]);
    expect(missingFields([], {})).toEqual(["/: different"]);
  });

  test("DR-08.3 list entries are matched by id and keep their order", () => {
    const withTableBetween = changedCopy((diagram) => {
      diagram.schema.tables.splice(1, 0, { id: "tags", name: "tags", params: [] });
    });
    expect(missingFields(savedDiagram, withTableBetween)).toEqual([]);
    const withoutUsers = changedCopy((diagram) => {
      diagram.schema.tables.shift();
    });
    expect(missingFields(savedDiagram, withoutUsers)).toEqual(["/schema/tables/users: gone"]);
    const reversed = changedCopy((diagram) => {
      diagram.schema.tables.reverse();
    });
    expect(missingFields(savedDiagram, reversed)).toEqual(["/schema/tables: different order"]);
  });

  test("DR-08.3 list entries without an id are matched by position", () => {
    const withOtherParams = (params: number[]) =>
      changedCopy((diagram) => {
        diagram.schema.tables[0]!.params = params;
      });
    const path = "/schema/tables/users/params";
    expect(missingFields(savedDiagram, withOtherParams([10, 3]))).toEqual([`${path}/1: different`]);
    expect(missingFields(savedDiagram, withOtherParams([10, 2, 1]))).toEqual([
      `${path}: different length`,
    ]);
    expect(missingFields(savedDiagram, withOtherParams([10]))).toEqual([
      `${path}: different length`,
      `${path}/1: gone`,
    ]);
  });

  test("DR-08.3 only the changes the upgrade steps make on purpose are left out", () => {
    const upgraded = {
      ...structuredClone(savedDiagram),
      format_version: 8,
      settings: { autosave_seconds: 20, dialect: "mysql" },
    };
    expect(missingFields(savedDiagram, upgraded)).toEqual([
      "/format_version: different",
      "/settings/autosave_seconds: different",
    ]);
    expect(missingFields(savedDiagram, upgraded, diagramChangesOnPurpose(5))).toEqual([]);
    expect(missingFields(savedDiagram, upgraded, diagramChangesOnPurpose(6))).toEqual([
      "/settings/autosave_seconds: different",
    ]);
    const withOtherInterval = {
      ...upgraded,
      settings: { autosave_seconds: 60, dialect: "mysql" },
    };
    expect(missingFields(savedDiagram, withOtherInterval, diagramChangesOnPurpose(5))).toEqual([
      "/settings/autosave_seconds: different",
    ]);
  });
});
