// What a reading's log says (IM-04.1), for the Import dialog and for an agent's answer (MC-08.5).
import type { ImportReading } from "./import-source.ts";

export type ImportLogEntry = {
  key: string;
  line: number | null;
  /** The warning; null for a skipped statement. */
  text: string | null;
  /** The skipped statement; null for a warning. */
  statement: string | null;
};

/** Every warning and skipped statement in line order, those without a line first. */
export function importLogEntries(
  reading: Pick<ImportReading, "warnings" | "skipped">,
): ImportLogEntry[] {
  return [
    ...reading.warnings.map((warning, index) => ({
      key: `warning-${index}`,
      line: warning.line,
      text: warning.message,
      statement: null,
    })),
    ...reading.skipped.map((skipped, index) => ({
      key: `skipped-${index}`,
      line: skipped.line,
      text: null,
      statement: skipped.statement,
    })),
  ].sort((first, second) => (first.line ?? 0) - (second.line ?? 0));
}
