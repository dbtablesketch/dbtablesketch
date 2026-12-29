// Puts an agent's schema in the open diagram while that has no object (MC-08.5), as File > Import
// does: read by the editor's own core session and made as one undo step.
import {
  hasImportableObjects,
  problemMessage,
} from "#lib/features/canvas-ui/import-dialog/import-flow.svelte.ts";
import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import { readLinkChanges } from "#lib/features/diagram-links/link-changes.ts";
import { agentToolMessages } from "#lib/i18n/agent-tool-messages.ts";
import { diagramLinkMessages } from "#lib/i18n/diagram-link-messages.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import { AgentToolError, type PageWithDiagram } from "./agent-tool.ts";
import { notOpened, toolGone, type OpenedSchema } from "./open-schema.ts";
import type { SchemaInput } from "./schema-input.ts";

export async function fillEmptyDiagram(
  page: PageWithDiagram,
  schema: SchemaInput,
  signal: AbortSignal,
): Promise<OpenedSchema> {
  const { importSource } = page;
  await requireEmptyDiagram(page);
  const reading = await readSchema(page, schema);
  try {
    if (!hasImportableObjects(reading.stats)) {
      throw notOpened(editorMessages.importDialog.nothingToImport, reading);
    }
    // Asked again: somebody else may have added an object while the schema was read.
    await requireEmptyDiagram(page);
    if (signal.aborted || !page.isFillable()) {
      throw toolGone();
    }
    await importSource.apply(reading.import_id, "keep_both");
  } catch (error) {
    await importSource.discard(reading.import_id).catch(() => undefined);
    throw error instanceof AgentToolError ? error : notOpened(problemMessage(error));
  }
  page.reportReading(reading, agentToolMessages.openSchema.logTitle);
  return {
    isNewDiagram: false,
    tableCount: reading.stats.tables,
    dialect: page.dialect(),
    reading,
  };
}

async function requireEmptyDiagram({ importSource }: PageWithDiagram): Promise<void> {
  if (!(await importSource.isDiagramEmpty())) {
    throw new AgentToolError("not_empty", agentToolMessages.openSchema.notEmpty);
  }
}

async function readSchema(
  { importSource }: PageWithDiagram,
  { kind, text, dialect }: SchemaInput,
): Promise<ImportReading> {
  const bytes = new TextEncoder().encode(text).buffer as ArrayBuffer;
  try {
    if (kind !== "patch") {
      return await importSource.parse(bytes, kind === "ddl" ? "sql" : "dbml", dialect ?? undefined);
    }
    // Import tells changes from the other formats by itself, so a text that is none stops here.
    const changes = readLinkChanges(text, diagramLinkMessages.pastedChanges);
    if (!changes.ok) {
      throw new Error(changes.message);
    }
    return await importSource.parse(bytes);
  } catch (error) {
    throw notOpened(problemMessage(error));
  }
}
