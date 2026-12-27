// Writes the drawings on the templates' cards (TP-01.1) from the templates' own documents:
//
//     (cd apps/web && bun run build:template-drawings)
//
// Run it after a change of a template; template-drawing.test.ts fails when it was forgotten.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { readDiagramFile } from "@dbtablesketch/file-format";

import { drawingOfDiagram } from "./template-drawing.ts";

const templatesFolder = import.meta.dirname;
const fileEnding = ".dbts.json";

const drawings = Object.fromEntries(
  readdirSync(join(templatesFolder, "files"))
    .filter((fileName) => fileName.endsWith(fileEnding))
    .sort()
    .map((fileName) => {
      const read = readDiagramFile(readFileSync(join(templatesFolder, "files", fileName), "utf8"));
      if (!read.ok) {
        throw new Error(`${fileName}: ${read.problem.message}`);
      }
      return [fileName.slice(0, -fileEnding.length), drawingOfDiagram(read.diagram)];
    }),
);

const drawingsFile = join(templatesFolder, "template-drawings.json");
writeFileSync(drawingsFile, `${JSON.stringify(drawings, null, 2)}\n`);
console.log(`Wrote ${Object.keys(drawings).length} drawings to ${drawingsFile}`);
