// Writes what the example pages show of the app's templates (#1586): the tables, the SQL for
// PostgreSQL and MySQL, and the picture in both themes, all from the template's own file by the
// app's own core and image export, never by hand. lib/examples/examples.test.ts fails once a
// template or the app writes something else; run this again then.
//
//     bun scripts/write-example-diagrams.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Diagram, Dialect } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";

import { CoreClient } from "../../apps/web/src/lib/core/core-client";
import { createTypescriptCore } from "../../apps/web/src/lib/core/ts-core/index";
import { diagramSvg } from "../../apps/web/src/lib/features/canvas-ui/image-export/diagram-svg";
import { readImageColors } from "../../apps/web/src/lib/features/canvas-ui/image-export/image-colors";
import type { TextMeasurer } from "../../apps/web/src/lib/features/canvas-ui/image-export/svg-text";
import type { ExampleDiagramFile } from "../lib/examples/example-diagrams";
import { type ExampleId, exampleIds } from "../lib/examples/example-ids";
import { templateFilePath } from "../lib/examples/template-file";

const websiteFolder = join(import.meta.dir, "..");
const repositoryRoot = join(websiteFolder, "..");

export const exampleDiagramsFilePath = join(
  websiteFolder,
  "lib",
  "examples",
  "example-diagrams.json",
);
export const examplePicturesFolder = join(websiteFolder, "public", "examples");

const pictureThemes = ["light", "dark"] as const;
type PictureTheme = (typeof pictureThemes)[number];

/** A picture's file in `public/examples`, and what is in it. */
export type ExamplePicture = { fileName: string; svg: string };

const themeStyles = readFileSync(
  join(repositoryRoot, "packages", "ui", "src", "theme.css"),
  "utf8",
);

/** The app's design tokens in one theme; the dark ones stand in `.dark` and come last. */
function themeTokens(theme: PictureTheme): Map<string, string> {
  const darkStart = themeStyles.indexOf("\n.dark {");
  const tokensOf = (styles: string) =>
    [...styles.matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)].map(
      ([, name, value]) => [name!, value!] as const,
    );
  const darkEnd = themeStyles.indexOf("\n}", darkStart);
  return new Map([
    ...tokensOf(themeStyles.slice(0, darkStart)),
    ...(theme === "dark" ? tokensOf(themeStyles.slice(darkStart, darkEnd)) : []),
  ]);
}

/**
 * Text as wide as the usual system fonts have it. The export's own estimate is a little wide, which
 * breaks a note into more lines than fit on it.
 */
const systemFontMeasurer: TextMeasurer = {
  width: (text, fontSize, font) => text.length * fontSize * (font === "mono" ? 0.6 : 0.49),
  fontHeight: (fontSize) => ({ ascent: fontSize * 0.95, descent: fontSize * 0.24 }),
};

/** The colors the app's image export would read from its page in that theme. */
function pictureColors(theme: PictureTheme) {
  const tokens = themeTokens(theme);
  const browserStyles = globalThis.getComputedStyle;
  // There is no page here, so the tokens are answered from the file they are written in.
  globalThis.getComputedStyle = () =>
    ({
      getPropertyValue: (property: string) => tokens.get(property.replace(/^--/, "")) ?? "",
    }) as CSSStyleDeclaration;
  try {
    return readImageColors({} as Element);
  } finally {
    globalThis.getComputedStyle = browserStyles;
  }
}

/** Opens the template in a core of its own, converted to `dialect` where it is for another one. */
async function withTemplate<Answer>(
  id: ExampleId,
  dialect: Dialect | null,
  ask: (client: CoreClient, template: Diagram) => Promise<Answer>,
): Promise<Answer> {
  const text = readFileSync(templateFilePath(repositoryRoot, id), "utf8");
  const template = JSON.parse(text) as Diagram;
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  try {
    await client.request("open", {
      bytes: new TextEncoder().encode(text).buffer as ArrayBuffer,
    });
    if (dialect !== null && dialect !== template.dialect) {
      await client.request("apply", {
        label: "Change dialect",
        merge_key: null,
        ops: [{ op: "dialect.change", dialect }],
      });
    }
    return await ask(client, template);
  } finally {
    client.close();
  }
}

/** The SQL as File > Export > SQL writes it. */
const exportedSql = (id: ExampleId, dialect: Dialect) =>
  withTemplate(id, dialect, async (client) => {
    const exported = await client.request("export", { format: "sql", scope: "all", options: {} });
    return new TextDecoder().decode(exported.bytes);
  });

/** The picture as File > Export > SVG draws it, without the diagram in it. */
const drawnPicture = (id: ExampleId, theme: PictureTheme) =>
  withTemplate(id, null, async (client) => {
    const { render } = await client.request("render.get", { scope: "all", detail: "full" });
    const drawing = diagramSvg(render, {
      style: "onlineDocs",
      background: "style",
      scale: 1,
      notation: "crows_foot",
      gridStyle: "lines",
      colors: pictureColors(theme),
      measureText: systemFontMeasurer,
    });
    if (drawing === null) {
      throw new Error(`The template ${id} has nothing to draw.`);
    }
    return drawing;
  });

async function exampleDiagram(id: ExampleId): Promise<ExampleDiagramFile> {
  const { width, height } = await drawnPicture(id, "light");
  const [postgresql, mysql] = await Promise.all([
    exportedSql(id, "postgresql"),
    exportedSql(id, "mysql"),
  ]);
  return withTemplate(id, null, async (_client, { name, dialect, schema }) => {
    const schemaNames = new Map(schema.schemas.map((namespace) => [namespace.id, namespace.name]));
    const groupNames = new Map(schema.groups.map((group) => [group.id, group.name]));
    const tableNames = new Map(
      schema.tables.map((table) => [
        table.id,
        table.schema_id === null ? table.name : `${schemaNames.get(table.schema_id)}.${table.name}`,
      ]),
    );
    return {
      id,
      name,
      dialect,
      picture: { width, height },
      tables: schema.tables.map((table) => ({
        name: tableNames.get(table.id)!,
        group: table.group_id === null ? null : groupNames.get(table.group_id)!,
        comment: table.comment,
      })),
      relationships: schema.relationships.map(({ kind, from, to }) => ({
        kind,
        from: tableNames.get(from.table_id)!,
        to: tableNames.get(to.table_id)!,
      })),
      sql: { postgresql, mysql },
    };
  });
}

/** Every example's facts, in the order of the pages. */
export async function buildExampleDiagrams(): Promise<ExampleDiagramFile[]> {
  return Promise.all(exampleIds.map(exampleDiagram));
}

/** Every example's picture in both themes. */
export async function buildExamplePictures(): Promise<ExamplePicture[]> {
  return Promise.all(
    exampleIds.flatMap((id) =>
      pictureThemes.map(async (theme) => ({
        fileName: `${id}-${theme}.svg`,
        svg: `${(await drawnPicture(id, theme)).svg}\n`,
      })),
    ),
  );
}

if (import.meta.main) {
  writeFileSync(
    exampleDiagramsFilePath,
    `${JSON.stringify(await buildExampleDiagrams(), null, 2)}\n`,
  );
  mkdirSync(examplePicturesFolder, { recursive: true });
  for (const { fileName, svg } of await buildExamplePictures()) {
    writeFileSync(join(examplePicturesFolder, fileName), svg);
  }
  console.log("Wrote lib/examples/example-diagrams.json and the pictures in public/examples.");
}
