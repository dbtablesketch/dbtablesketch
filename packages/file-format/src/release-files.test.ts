// The file of every published release opens with everything in it (DR-08.3). The Rust core's
// reader has the same test in `crates/dbtablesketch-core/tests/file_format_releases.rs`.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { diagramChangesOnPurpose, missingFields } from "../../../scripts/release/missing-fields";
import { currentFormatVersion, readDiagramFile, writeDiagramFile } from "./index";

const releasesFolder = join(import.meta.dirname, "..", "fixtures", "releases");
const releaseFileNames = readdirSync(releasesFolder).sort();

type SavedDiagram = {
  format_version: number;
  schema: { tables: { columns: unknown[] }[]; relationships: unknown[]; notes: unknown[] };
  layout: { tables: Record<string, unknown> };
};

function openDiagram(text: string) {
  const readResult = readDiagramFile(text);
  if (!readResult.ok) {
    throw new Error([readResult.problem.message, ...readResult.problem.details].join("\n"));
  }
  return readResult;
}

describe("DR-08.3 a diagram saved by any release opens", () => {
  test("DR-08.3 the first releases have their files", () => {
    expect(releaseFileNames).toEqual(
      expect.arrayContaining(["0.1.0-beta.1.dbts.json", "0.1.0-beta.2.dbts.json"]),
    );
  });

  test.each(releaseFileNames)("DR-08.3 %s opens with everything it had", (fileName) => {
    const savedText = readFileSync(join(releasesFolder, fileName), "utf8");
    const saved = JSON.parse(savedText) as SavedDiagram;
    expect(saved.schema.tables.flatMap((table) => table.columns)).not.toEqual([]);
    expect(saved.schema.relationships).not.toEqual([]);
    expect(saved.schema.notes).not.toEqual([]);
    expect(Object.keys(saved.layout.tables)).not.toEqual([]);

    const opened = openDiagram(savedText);
    const isOlderFormat = saved.format_version < currentFormatVersion;
    expect(opened.readOnly).toBe(false);
    expect(opened.upgradedFrom).toBe(isOlderFormat ? saved.format_version : null);
    // The notice of the upgrade is the only sentence a person may see.
    expect(opened.warnings).toEqual(
      isOlderFormat ? [expect.stringContaining("it was upgraded to version")] : [],
    );
    expect(
      missingFields(saved, opened.diagram, diagramChangesOnPurpose(saved.format_version)),
    ).toEqual([]);

    const writtenText = writeDiagramFile(opened.diagram);
    const reopened = openDiagram(writtenText);
    expect(reopened.warnings).toEqual([]);
    expect(reopened.diagram).toEqual(opened.diagram);
    expect(writeDiagramFile(reopened.diagram)).toBe(writtenText);
  });
});
