// Downloads the open diagram in the formats the editor writes, one after another, for the tests that
// show each still works (EX-11.2): with the network gone (PG-10.2), locked (DM-12.3) and on the server
// build. All of them in one test come close to its time limit on a slow machine, so those tests take
// a part of the formats each (`formatParts`).
import { readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

import type { ExportFormatId } from "../../src/lib/features/import-export/export-formats.ts";
import {
  canWriteImage,
  expectFormatRefused,
  exportDialog,
  openExportWithFormat,
} from "./export-images-pages";

type WrittenFormat = {
  formatLabel: string;
  fileStart: RegExp;
  mediaType: string;
  loadsWithFirstFile?: true;
};

/** Every format of the export dialog but the SQL of the other dialects, which asks to switch first. */
type WrittenFormatId = Exclude<ExportFormatId, "mysql" | "mariadb" | "sqlServer" | "sqlite">;

const sqlFile = { fileStart: /^[\s\S]*CREATE TABLE /, mediaType: "application/sql" };

/**
 * The formats the editor writes of a PostgreSQL diagram, with how each one's file begins. By the
 * format's id, so the type check names a new format that is missing here.
 */
const writtenFormats: Record<WrittenFormatId, WrittenFormat> = {
  postgresql: { formatLabel: "PostgreSQL", ...sqlFile },
  webp: { formatLabel: "WebP", fileStart: /^RIFF/, mediaType: "image/webp" },
  png: { formatLabel: "PNG", fileStart: /^.PNG/, mediaType: "image/png" },
  jpg: { formatLabel: "JPG", fileStart: /^\u00ff\u00d8\u00ff/, mediaType: "image/jpeg" },
  svg: { formatLabel: "SVG", fileStart: /^<svg /, mediaType: "image/svg+xml" },
  // Its writer is not loaded ahead (EX-15.5).
  pdf: {
    formatLabel: "PDF",
    fileStart: /^%PDF-/,
    mediaType: "application/pdf",
    loadsWithFirstFile: true,
  },
  dbml: { formatLabel: "DBML", fileStart: /^[\s\S]*Table /, mediaType: "text/plain" },
  json: { formatLabel: "JSON", fileStart: /^\{/, mediaType: "application/json" },
  diagramHtml: { formatLabel: "HTML file", fileStart: /^<!doctype html>/, mediaType: "text/html" },
  laravelMigrations: {
    formatLabel: "Laravel migrations",
    fileStart: /^PK/,
    mediaType: "application/zip",
  },
  laravelBlueprint: {
    formatLabel: "Laravel Blueprint",
    fileStart: /^[\s\S]*\nmodels:\n/,
    mediaType: "application/yaml",
  },
  adonisMigrations: {
    formatLabel: "AdonisJS migrations",
    fileStart: /^PK/,
    mediaType: "application/zip",
  },
  markdownForAi: { formatLabel: "Markdown for AI", fileStart: /^# /, mediaType: "text/markdown" },
  // Its writer is not loaded ahead (DC-05.4), so a first one needs the network.
  dataDictionaryPdf: {
    formatLabel: "Data dictionary (PDF)",
    fileStart: /^%PDF-/,
    mediaType: "application/pdf",
    loadsWithFirstFile: true,
  },
};

type MediaTypeWindow = { fileMediaTypes?: string[] };

/** Notes the media type of every file the page hands to the browser from now on. */
async function noteMediaTypes(page: Page): Promise<void> {
  await page.evaluate(() => {
    const noted = window as unknown as MediaTypeWindow;
    if (noted.fileMediaTypes) {
      return;
    }
    const mediaTypes: string[] = [];
    noted.fileMediaTypes = mediaTypes;
    const createObjectUrl = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (source: Blob | MediaSource) => {
      mediaTypes.push(source instanceof Blob ? source.type : "");
      return createObjectUrl(source);
    };
  });
}

/**
 * Exports the diagram in one format, and checks the file's name against the one the dialog shows,
 * its media type and how it begins. Answers its bytes.
 */
async function downloadFormat(page: Page, format: WrittenFormat): Promise<Buffer> {
  const { formatLabel, fileStart, mediaType } = format;
  const dialog = await openExportWithFormat(page, formatLabel);
  await expect(dialog).not.toContainText("export is not available yet");
  const shownFileName = await dialog.locator("[data-export-file-name]").textContent();
  expect(shownFileName, formatLabel).toMatch(/^[a-z0-9-]+(\.dbts)?\.[a-z]+$/);
  await noteMediaTypes(page);
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename(), formatLabel).toBe(shownFileName);
  // The file is the last the page made: an image is drawn from one made before it.
  const lastMediaType = await page.evaluate(() =>
    (window as unknown as MediaTypeWindow).fileMediaTypes?.at(-1),
  );
  expect(lastMediaType, formatLabel).toBe(mediaType);
  const bytes = readFileSync(await download.path());
  expect(bytes.toString("latin1"), formatLabel).toMatch(fileStart);
  await expect(exportDialog(page)).toBeHidden();
  return bytes;
}

/** How many formats one test downloads. */
const formatsInPart = 5;

/** Some of the written formats, for a test of their own. */
export type FormatPart = {
  /** The formats' labels, for the test's name. */
  labels: string;
  formats: WrittenFormat[];
};

/**
 * Every written format, a few in each part, so that the parts together leave none out. With the
 * network gone, only those whose writer is loaded ahead.
 */
export function formatParts({ isOffline = false } = {}): FormatPart[] {
  const formats = Object.values(writtenFormats).filter(
    (format) => !(isOffline && format.loadsWithFirstFile),
  );
  const parts: FormatPart[] = [];
  for (let start = 0; start < formats.length; start += formatsInPart) {
    const formatsOfPart = formats.slice(start, start + formatsInPart);
    parts.push({
      labels: formatsOfPart.map(({ formatLabel }) => formatLabel).join(", "),
      formats: formatsOfPart,
    });
  }
  return parts;
}

/**
 * Exports the diagram once in each of these formats and checks each file is of that format. Answers
 * the files by the format's label.
 */
export async function downloadFormats(
  page: Page,
  formats: readonly WrittenFormat[],
): Promise<Map<string, Buffer>> {
  const files = new Map<string, Buffer>();
  for (const format of formats) {
    if (format.mediaType === "image/webp" && !(await canWriteImage(page, format.mediaType))) {
      await expectFormatRefused(
        await openExportWithFormat(page, format.formatLabel),
        format.formatLabel,
      );
      continue;
    }
    files.set(format.formatLabel, await downloadFormat(page, format));
  }
  return files;
}

/** Exports the diagram in every written format, for a test that compares all the files. */
export function downloadEveryFormat(page: Page): Promise<Map<string, Buffer>> {
  return downloadFormats(page, Object.values(writtenFormats));
}

/** Exports a diagram as the SQL of its own dialect, by the format's label. */
export async function downloadSql(page: Page, formatLabel: string): Promise<void> {
  await downloadFormat(page, { formatLabel, ...sqlFile });
}
