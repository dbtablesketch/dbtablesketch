// The real editor's export source (EX-01, D16 of the core-handoff plan): the editor's own core
// session writes SQL in the diagram's dialect, JSON and DBML for the chosen scope. Images (EX-07,
// EX-08, part 8c) are drawn by our own renderer from the scope's render data at the full level:
// SVG as drawn, WebP, PNG and JPG rasterized from it, and PDF written from it in a worker (EX-15).
import type {
  ExportFormat as CoreExportFormat,
  Diagram,
  Dialect,
  Id,
  IndexEntry,
  RenderData,
  Scope,
} from "@dbtablesketch/core-protocol";

import { prepareExportModule } from "#lib/core";
import type {
  ExportOptions,
  ExportRequest,
  ExportScopeChoice,
  ExportSource,
} from "#lib/features/canvas-ui/export-dialog/export-source.ts";
import {
  diagramSvg,
  type DiagramSvg,
  type DiagramSvgOptions,
} from "#lib/features/canvas-ui/image-export/diagram-svg.ts";
import {
  readImageColors,
  type ImageColors,
} from "#lib/features/canvas-ui/image-export/image-colors.ts";
import { boundsOfEntries, imageSizeOf } from "#lib/features/canvas-ui/image-export/image-size.ts";
import { canvasTextMeasurer } from "#lib/features/canvas-ui/image-export/svg-text.ts";
import {
  rasterizeSvg,
  type RasterMediaType,
} from "#lib/features/canvas-ui/image-export/rasterize-image.ts";
import type { LineLabels } from "#lib/features/canvas-ui/line-label.ts";
import { loadDiagramPdfWriter } from "#lib/features/diagram-pdf/load-diagram-pdf.ts";
import { exportDataDictionary } from "#lib/features/docs/download-data-dictionary.ts";
import { countAction } from "#lib/features/usage-analytics/count-action.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { GridStyle } from "#lib/state/layout-state.svelte.ts";

import { loadDiagramHtmlWriter } from "./diagram-html/load-diagram-html.ts";
import { loadDiagramIntoImage } from "./diagram-in-image/load-diagram-into-image.ts";
import { downloadBlob, downloadFile } from "./download-file.ts";
import {
  coreWrittenFormats,
  pageWrittenFormats,
  sqlFormatDialects,
} from "./editor-written-formats.ts";
import { isExportFormatId, type ExportFormat } from "./export-formats.ts";

/** The canvas's look an Online docs image copies (EX-07.2). */
export type CanvasLook = { gridStyle: GridStyle; lineLabels: LineLabels };

/** What an image is drawn from: the render data, in a style, on a page, at a scale. */
export type DiagramDrawing = {
  render: RenderData[];
  session: CoreSession;
  canvasLook: CanvasLook;
  style: DiagramSvgOptions["style"];
  background: DiagramSvgOptions["background"];
  scale: number;
  /** The theme's colors when the caller read them already; read from the page otherwise. */
  colors?: ImageColors;
};

/** The diagram's own part in how it is drawn, and the canvas's. */
function drawingLookOf(session: CoreSession, canvasLook: CanvasLook) {
  return {
    notation: session.relationshipStyle,
    gridStyle: canvasLook.gridStyle,
    lineLabels: canvasLook.lineLabels,
    dialect: session.dialect,
  };
}

/**
 * How the editor's image of render data is drawn (EX-07): the diagram's notation and dialect, the
 * canvas's grid and line labels, the theme's colors and the canvas's fonts, all as they are now. The
 * image export and the server dashboard's thumbnail (DM-01.6) both draw with it.
 */
export function drawingOptionsOf(drawing: Omit<DiagramDrawing, "render">): DiagramSvgOptions {
  const { session, canvasLook } = drawing;
  return {
    style: drawing.style,
    background: drawing.background,
    scale: drawing.scale,
    ...drawingLookOf(session, canvasLook),
    colors: drawing.colors ?? readImageColors(),
    measureText: canvasTextMeasurer(),
  };
}

/** The editor's image of render data; null when nothing is drawn. */
function drawDiagramSvg({ render, ...drawing }: DiagramDrawing): DiagramSvg | null {
  return diagramSvg(render, drawingOptionsOf(drawing));
}

export type EditorExportDependencies = {
  session: CoreSession;
  index: DiagramIndex;
  canvasLook: () => CanvasLook;
  /** The open diagram as it is now, with what is not saved yet. */
  readDocument: () => Promise<Diagram>;
  /**
   * Whether the diagram is on a server and not public there as far as this page knows, so that an
   * image holds it only when the person says so (EX-13.1).
   */
  isPrivateOnServer: () => boolean;
  /** The static app of this version, which the HTML file opens (EX-14.3). */
  staticAppAddress: string;
};

const rasterMediaTypes: Record<string, RasterMediaType> = {
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
};

/** WebP and JPG quality for Standard and High (EX-07.1). */
const imageQualities: Record<string, number> = { standard: 0.82, high: 0.95 };

/** The core's format for a registry format on this diagram, or null when it cannot write it. */
function coreFormatFor(format: ExportFormat, dialect: Dialect | ""): CoreExportFormat | null {
  if (format.category === "sql") {
    return dialect !== "" && sqlFormatDialects[format.id]?.includes(dialect) ? "sql" : null;
  }
  return coreWrittenFormats[format.id] ?? null;
}

function isImageFormat(format: ExportFormat): boolean {
  return format.category === "image";
}

/** The tables a file of the page's own writing has (EX-09.2). */
function tableIdsInScope(choice: ExportScopeChoice, index: DiagramIndex): Id[] | "all" {
  if (choice.scope === "selection") {
    return choice.selectedTableIds;
  }
  if (choice.scope === "group" && choice.groupId) {
    return index.tablesOf(choice.groupId).map((table) => table.id);
  }
  return "all";
}

function coreScopeFor(choice: ExportScopeChoice): Scope {
  if (choice.scope === "selection") {
    return { ids: choice.selectedTableIds };
  }
  if (choice.scope === "group" && choice.groupId) {
    // The core takes a group's tables and notes with it, as copying does (ts-core/clipboard.ts).
    return { ids: [choice.groupId] };
  }
  return "all";
}

/** The ids `render.get` needs: a group's own id does not bring its tables (part 8b Handoff). */
function renderScopeFor(choice: ExportScopeChoice, index: DiagramIndex): Scope {
  if (choice.scope === "selection") {
    return { ids: choice.selectedTableIds };
  }
  if (choice.scope === "group" && choice.groupId) {
    return { ids: [choice.groupId, ...index.tablesOf(choice.groupId).map((table) => table.id)] };
  }
  return "all";
}

function isDefined<Value>(value: Value | undefined): value is Value {
  return value !== undefined;
}

/** The index entries an image of the scope covers, for its size before drawing (EX-07.3). */
function entriesInScope(choice: ExportScopeChoice, index: DiagramIndex): IndexEntry[] {
  if (choice.scope === "selection") {
    return choice.selectedTableIds.map((tableId) => index.get(tableId)).filter(isDefined);
  }
  if (choice.scope === "group" && choice.groupId) {
    return [index.get(choice.groupId), ...index.tablesOf(choice.groupId)].filter(isDefined);
  }
  // Tables, groups and notes.
  return [...index.entries.values()];
}

/** The page under the drawing: the style's for WebP and JPG, the chosen one for PNG and SVG. */
function imageBackgroundOf(
  format: ExportFormat,
  options: ExportOptions,
): "style" | "transparent" | "white" {
  if (format.optionsKind === "svg") {
    return options.svgBackground === "white" ? "white" : "transparent";
  }
  if (format.optionsKind === "png") {
    return options.pngBackground === "transparent" ? "transparent" : "style";
  }
  return "style";
}

/** The options the core's exporter of a format takes, from the dialog's choices. */
function coreOptionsFor(format: ExportFormat, options: ExportOptions): Record<string, unknown> {
  if (format.optionsKind === "sql") {
    return {
      include_comments: options.includeComments,
      include_drop_statements: options.includeDropStatements,
      ...(format.hasTransactionalDdl ? { wrap_in_transaction: options.wrapInTransaction } : {}),
    };
  }
  if (format.optionsKind === "adonisMigrations") {
    return { adonis_version: options.adonisVersion };
  }
  return {};
}

export function createEditorExportSource(dependencies: EditorExportDependencies): ExportSource {
  const { session, index, canvasLook, readDocument, isPrivateOnServer, staticAppAddress } =
    dependencies;
  const labels = editorMessages.exportDialog;
  const canWrite = (format: ExportFormat) =>
    isImageFormat(format) ||
    pageWrittenFormats.includes(format.id) ||
    coreFormatFor(format, session.dialect) !== null;

  /** The scope's document as the JSON export writes it (EX-06.1), for a file that holds it. */
  async function scopeDocument(scope: ExportScopeChoice): Promise<ArrayBuffer> {
    return (await session.exportFile("json", coreScopeFor(scope), {})).bytes;
  }

  /** The same for an image; the person hears it when that fails. */
  async function readScopeDocument(scope: ExportScopeChoice): Promise<ArrayBuffer> {
    try {
      return await scopeDocument(scope);
    } catch (error) {
      throw new Error(labels.diagramNotIncluded, { cause: error });
    }
  }

  /** The image with the document in it; the person hears it when that fails, and gets no file. */
  async function putDiagramInto<Image>(
    write: (writer: Awaited<ReturnType<typeof loadDiagramIntoImage>>) => Promise<Image>,
  ): Promise<Image> {
    try {
      return await write(await loadDiagramIntoImage());
    } catch (error) {
      throw new Error(labels.diagramNotIncluded, { cause: error });
    }
  }

  async function writeImage(
    format: ExportFormat,
    fileName: string,
    scope: ExportScopeChoice,
    options: ExportOptions,
  ): Promise<void> {
    const scale = format.optionsKind === "svg" ? 1 : options.imageScale;
    const size = imageSizeOf(boundsOfEntries(entriesInScope(scope, index)), scale);
    if (!size) {
      throw new Error(labels.emptyScope);
    }
    if (size.isTooLarge) {
      throw new Error(labels.imageTooLargeToWrite);
    }
    const holdsDiagram = format.holdsDiagramOption === true && options.includeDiagram;
    // Asked for together, so no edit comes between what is drawn and what the image holds.
    const [render, diagramDocument] = await Promise.all([
      session.renderScope(renderScopeFor(scope, index)),
      holdsDiagram ? readScopeDocument(scope) : null,
    ]);
    const isPrint = options.imageStyle === "print";
    const colors = readImageColors();
    const drawn = drawDiagramSvg({
      render,
      session,
      canvasLook: canvasLook(),
      style: isPrint ? "print" : "onlineDocs",
      background: imageBackgroundOf(format, options),
      scale,
      colors,
    });
    if (!drawn) {
      throw new Error(labels.emptyScope);
    }
    if (format.optionsKind === "svg") {
      const svg =
        diagramDocument === null
          ? drawn.svg
          : await putDiagramInto((writer) =>
              writer.writeDiagramIntoSvg(drawn.svg, diagramDocument),
            );
      downloadBlob(fileName, new Blob([svg], { type: "image/svg+xml" }));
      return;
    }
    const mediaType = rasterMediaTypes[format.id];
    if (!mediaType) {
      throw new Error(labels.notInEditorYet(format.id));
    }
    const quality =
      format.optionsKind === "lossyImage" ? imageQualities[options.imageQuality] : undefined;
    // JPG has no transparency: the style's page color goes under it.
    const fill = mediaType === "image/jpeg" ? (isPrint ? "#ffffff" : colors.background) : null;
    const image = await rasterizeSvg(drawn, mediaType, quality, fill);
    downloadBlob(
      fileName,
      diagramDocument === null
        ? image
        : await putDiagramInto((writer) => writer.writeDiagramIntoPng(image, diagramDocument)),
    );
  }

  /** One HTML file with the scope's document in it (EX-14). */
  async function writeHtmlFile({ fileName, diagramName, scope }: ExportRequest): Promise<void> {
    const tableCount = entriesInScope(scope, index).filter(({ kind }) => kind === "table").length;
    let file: Blob;
    try {
      const [{ writeDiagramHtml }, diagramDocument] = await Promise.all([
        loadDiagramHtmlWriter(),
        scopeDocument(scope),
      ]);
      file = await writeDiagramHtml(diagramDocument, {
        appAddress: staticAppAddress,
        name: diagramName,
        tableCount,
        documentFileName: fileName.replace(/\.html$/, ".json"),
      });
    } catch (error) {
      throw new Error(labels.diagramHtmlNotWritten, { cause: error });
    }
    downloadBlob(fileName, file);
  }

  async function writePdf({
    fileName,
    diagramName,
    scope,
    options,
  }: ExportRequest): Promise<string | null> {
    if (entriesInScope(scope, index).length === 0) {
      throw new Error(labels.emptyScope);
    }
    // Read first: the look and the colors are those of the moment Download was pressed.
    const look = {
      ...drawingLookOf(session, canvasLook()),
      colors: readImageColors(),
    };
    const render = await session.renderScope(renderScopeFor(scope, index));
    const { writeDiagramPdfFile } = await loadDiagramPdfWriter();
    const { file, missingCharactersNote } = await writeDiagramPdfFile(render, {
      ...look,
      style: options.imageStyle === "print" ? "print" : "onlineDocs",
      background: "style",
      pageSize: options.pdfPageSize,
      title: diagramName,
    });
    downloadBlob(fileName, file);
    return missingCharactersNote;
  }

  async function writeFile(request: ExportRequest): Promise<string | null> {
    const { format, fileName, scope, options } = request;
    if (format.optionsKind === "pdf") {
      return writePdf(request);
    }
    if (isImageFormat(format)) {
      await writeImage(format, fileName, scope, options);
      return null;
    }
    if (format.optionsKind === "diagramHtml") {
      await writeHtmlFile(request);
      return null;
    }
    if (format.id === "dataDictionaryPdf") {
      await exportDataDictionary(await readDocument(), tableIdsInScope(scope, index), fileName);
      return null;
    }
    const coreFormat = coreFormatFor(format, session.dialect);
    if (!coreFormat) {
      throw new Error(labels.notInEditorYet(format.id));
    }
    const file = await session.exportFile(
      coreFormat,
      coreScopeFor(scope),
      coreOptionsFor(format, options),
    );
    downloadFile(fileName, file.bytes, file.mime);
    return null;
  }

  return {
    prepare: () => void prepareExportModule(),
    canWrite,
    downloadNote: (format, formatLabel) => {
      if (canWrite(format)) {
        return labels.editorNote;
      }
      if (format.category === "sql" && session.dialect !== "") {
        return labels.otherDialect(formatLabel, messages.dialectNames[session.dialect]);
      }
      return labels.notInEditorYet(formatLabel);
    },
    includesDiagramAtFirst: () => !isPrivateOnServer(),
    htmlFileAddress: () => staticAppAddress,
    imageSize: (scope, scale) => imageSizeOf(boundsOfEntries(entriesInScope(scope, index)), scale),
    write: async (request) => {
      const note = await writeFile(request);
      if (isExportFormatId(request.format.id)) {
        countAction?.("diagram exported", request.format.id);
      }
      return note;
    },
  };
}
