// The example pages against the app's templates they show (#1586): after a change of a template, or
// of what the app exports, run `bun scripts/write-example-diagrams.ts`.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { longestLinkLength } from "@dbtablesketch/core-protocol/link-rules";

import { readSnapshotData } from "../../../apps/web/src/lib/features/diagram-links/snapshot-link";
import {
  buildExampleDiagrams,
  buildExamplePictures,
  examplePicturesFolder,
} from "../../scripts/write-example-diagrams";
import { searchPages } from "../search-pages/search-pages";
import { exampleAppLink } from "./example-app-link";
import { exampleDiagrams } from "./example-diagrams";
import { exampleIds } from "./example-ids";
import {
  describedGroups,
  exampleDiagramOf,
  examplePages,
  examplesOverview,
  pictureText,
} from "./example-pages";
import { templateFilePath } from "./template-file";

const websiteFolder = join(import.meta.dir, "..", "..");
const repositoryRoot = join(websiteFolder, "..");

test("there is a page for each template of the app's start page, and no other", () => {
  const templatesFolder = join(templateFilePath(repositoryRoot, "blog"), "..");
  const templateIds = readdirSync(templatesFolder).map((name) => name.replace(".dbts.json", ""));
  expect([...exampleIds].sort()).toEqual(templateIds.sort() as (typeof exampleIds)[number][]);
});

test("the tables and the SQL of each example are what the app has for its template today", async () => {
  expect([...exampleDiagrams]).toEqual(await buildExampleDiagrams());
});

test("the pictures are what the app's image export draws of the templates today", async () => {
  const pictures = await buildExamplePictures();
  expect(readdirSync(examplePicturesFolder).sort()).toEqual(
    pictures.map(({ fileName }) => fileName).sort(),
  );
  for (const { fileName, svg } of pictures) {
    const isSame = readFileSync(join(examplePicturesFolder, fileName), "utf8") === svg;
    expect(isSame, fileName).toBe(true);
  }
});

for (const examplePage of examplePages) {
  const diagram = exampleDiagramOf(examplePage.id);

  test(`${examplePage.id}: the page fits into a search result`, () => {
    expect(`${examplePage.title} | DBTableSketch`.length).toBeLessThanOrEqual(60);
    expect(examplePage.description.length).toBeLessThanOrEqual(155);
  });

  test(`${examplePage.id}: every decision stands on SQL that the app exports`, () => {
    const sql = diagram.sql[diagram.dialect === "mysql" ? "mysql" : "postgresql"];
    const exportedLines = sql.split("\n").map((line) => line.trim());
    for (const { title, sql: lines } of examplePage.decisions) {
      expect(lines.length, title).toBeGreaterThan(0);
      for (const line of lines) {
        const isExported = exportedLines.some((exportedLine) => exportedLine.startsWith(line));
        expect(isExported, `${title}: ${line}`).toBe(true);
      }
    }
  });

  test(`${examplePage.id}: every table has one line of its own`, () => {
    const described = describedGroups(examplePage).flatMap(({ tables }) => tables);
    expect(described.map(({ name }) => name).sort()).toEqual(
      diagram.tables.map(({ name }) => name).sort(),
    );
    for (const { name, line } of described) {
      expect(line.trim(), name).not.toBe("");
    }
    expect(new Set(described.map(({ line }) => line)).size).toBe(described.length);
    // A line for a table that the template no longer has.
    const tableNames = diagram.tables.map(({ name }) => name);
    expect(
      Object.keys(examplePage.tableLines).filter((name) => !tableNames.includes(name)),
    ).toEqual([]);
  });

  test(`${examplePage.id}: the picture's text and the description name the number of tables`, () => {
    expect(pictureText(examplePage)).toContain(`with ${diagram.tables.length} tables`);
    expect(examplePage.description).toContain(`${diagram.tables.length} tables`);
  });

  test(`${examplePage.id}: the link holds the template whole, as the app unpacks it`, async () => {
    const link = exampleAppLink("https://dbtablesketch.com/app/", examplePage.id, websiteFolder);
    expect(link.length).toBeLessThan(longestLinkLength);
    const [address, data] = link.split("#snapshot=");
    expect(address).toBe("https://dbtablesketch.com/app/");
    const document = await readSnapshotData(data!);
    const template = readFileSync(templateFilePath(repositoryRoot, examplePage.id), "utf8");
    expect(JSON.parse(new TextDecoder().decode(document!))).toEqual(JSON.parse(template));
  });
}

test("the MySQL text runs on MySQL: what it refuses is converted, or left out with a comment (#1594)", () => {
  for (const { id } of examplePages) {
    expect(exampleDiagramOf(id).sql.mysql).not.toContain("gen_random_uuid()");
  }
  const shop = exampleDiagramOf("online-shop").sql.mysql;
  expect(shop).toContain("uuid()");
  // The pairs of the key stand in the order of the unique key they point to.
  expect(shop).toContain(
    "FOREIGN KEY (`customer_id`, `shipping_address_id`) REFERENCES `addresses` (`customer_id`, `id`)",
  );
  const tracker = exampleDiagramOf("project-tracker").sql.mysql;
  expect(tracker).not.toContain("CONSTRAINT `tasks_not_its_own_parent`");
  expect(tracker).toContain("The check tasks_not_its_own_parent");
});

test("the page with all examples fits into a search result and names their number", () => {
  expect(`${examplesOverview.title} | DBTableSketch`.length).toBeLessThanOrEqual(60);
  expect(examplesOverview.description.length).toBeLessThanOrEqual(155);
  expect(examplePages).toHaveLength(5);
  expect(examplesOverview.intro).toStartWith("Five ");
  expect(examplesOverview.description).toStartWith("Five ");
});

test("no two examples, and no example and search page, share a title, a description or a heading", () => {
  const pages = [examplesOverview, ...examplePages, ...searchPages];
  for (const field of ["title", "description", "heading", "intro"] as const) {
    expect(new Set(pages.map((page) => page[field])).size, field).toBe(pages.length);
  }
});
