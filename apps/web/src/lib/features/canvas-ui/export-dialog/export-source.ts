// The port the export dialog writes through (EX-01, D12 and part 7 of the core-handoff plan): the
// design preview and the real editor each supply one, so both share the dialog. The dialog keeps
// the scope and the options; the source says what it can write and writes it.
import type { DiagramPageSize } from "#lib/features/diagram-pdf/page-size.ts";
import type { ExportFormat } from "#lib/features/import-export/export-formats.ts";

export type ExportScope = "diagram" | "selection" | "group";

export type ExportScopeChoice = {
  scope: ExportScope;
  selectedTableIds: string[];
  groupId: string | null;
};

/** A group the scope can be, with the number of tables in it. */
export type ExportGroup = { id: string; name: string; tableCount: number };

/** The dialog's option choices, as it holds them (values from the option radios). */
export type ExportOptions = {
  includeDropStatements: boolean;
  includeComments: boolean;
  wrapInTransaction: boolean;
  imageQuality: string;
  /** The scale factor: 1.25 (Standard) or 2 (Large). */
  imageScale: number;
  imageStyle: string;
  /** Whether the image holds the diagram (EX-13); false for a format that cannot. */
  includeDiagram: boolean;
  pngBackground: string;
  svgBackground: string;
  pdfPageSize: DiagramPageSize;
  adonisVersion: string;
};

export type ExportRequest = {
  format: ExportFormat;
  fileName: string;
  diagramName: string;
  scope: ExportScopeChoice;
  options: ExportOptions;
};

/** EX-07.3: images over 25 megapixels or 16,384 px on an edge are refused. */
export const imageMegapixelLimit = 25;
export const imageEdgeLimit = 16_384;

export type ImageSize = { width: number; height: number; isTooLarge: boolean };

export type ExportSource = {
  /** Called when the dialog opens, so what writes the files is on its way before Download. */
  prepare: () => void;
  /** Whether this page can write the format now. */
  canWrite: (format: ExportFormat) => boolean;
  /** The note under Download for a scope with tables. */
  downloadNote: (format: ExportFormat, formatLabel: string) => string;
  /** The image's size at a scale for the scope, or null when the scope has no tables. */
  imageSize: (scope: ExportScopeChoice, scale: number) => ImageSize | null;
  /**
   * Whether "Include the diagram" is on when the dialog opens (EX-13.1), asked each time. Left out
   * by a page that cannot put the diagram into an image yet: it shows no option.
   */
  includesDiagramAtFirst?: () => boolean;
  /** The app's address that the HTML file opens (EX-14.1); left out by a page that names none yet. */
  htmlFileAddress?: () => string;
  /**
   * Writes the file and hands it to the browser; throws when it cannot. Gives what the person
   * should know about the file, or null when there is nothing to say.
   */
  write: (request: ExportRequest) => Promise<string | null>;
};
