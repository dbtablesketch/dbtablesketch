// Opens an agent's schema as a new diagram that nothing saves before the person does (MC-08.5), as a
// link that holds a schema opens (PG-04). Loaded with the first call from a page without a diagram.
import { goto } from "$app/navigation";

import { openLinkContent } from "#lib/features/diagram-links/open-diagram-link.ts";
import { shortSessionStarter } from "#lib/features/diagrams/start-short-session.ts";
import { placeOfVisitor } from "#lib/features/tools/visitor-place.ts";
import { agentToolMessages } from "#lib/i18n/agent-tool-messages.ts";
import { diagramLinkMessages } from "#lib/i18n/diagram-link-messages.ts";
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";
import { describeDiagramFile } from "#lib/storage/diagram-summary.ts";

import { AgentToolError, type PageWithoutDiagram } from "./agent-tool.ts";
import { notOpened, toolGone, type OpenedSchema } from "./open-schema.ts";
import type { SchemaInput } from "./schema-input.ts";

/** Where the page's visitor draws: a server's tools pages are open without signing in. */
async function placeOf({ name, place }: PageWithoutDiagram): Promise<DiagramPlace> {
  if (name !== "tools" || place.kind !== "server") {
    return place;
  }
  const visitorPlace = await placeOfVisitor(place);
  if (visitorPlace === null) {
    throw new AgentToolError("sign_in_first", agentToolMessages.openSchema.signInFirst);
  }
  return visitorPlace;
}

export async function openAsNewDiagram(
  page: PageWithoutDiagram,
  schema: SchemaInput,
  signal: AbortSignal,
): Promise<OpenedSchema> {
  const place = await placeOf(page);
  const result = await openLinkContent(
    { ...schema, unknownDriver: null },
    {
      startSession: shortSessionStarter(place),
      signal,
      changesWords: diagramLinkMessages.pastedChanges,
    },
  );
  if (!result.ok) {
    throw notOpened(result.problem.message, result.problem.reading);
  }
  // Going to the diagram ends this page's tools too, so only before it this means that the person
  // has left.
  if (signal.aborted) {
    throw toolGone();
  }
  const { diagramId, file } = result.opened;
  const { tableCount, dialect } = describeDiagramFile(file.bytes);
  const reading = file.openedLink?.reading ?? null;
  const { logTitle } = agentToolMessages.openSchema;
  page.handOff.put(diagramId, { ...file, openedLink: { reading, logTitle } });
  // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
  await goto(place.diagramPath(diagramId));
  return { isNewDiagram: true, tableCount, dialect, reading };
}
