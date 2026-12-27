// Steps the template tests share: a template's document as the file format reads it, and what
// Issues lists for it, asked from the real core in a worker as the editor asks (EX-12).
import type { Diagram, IssueList } from "@dbtablesketch/core-protocol";
import { readDiagramFile } from "@dbtablesketch/file-format";

import { startCoreWorker } from "#lib/core";

import { diagramTemplates, type DiagramTemplate } from "./diagram-templates.ts";

export function templateWithId(id: string): DiagramTemplate {
  const template = diagramTemplates.find((candidate) => candidate.id === id);
  if (!template) {
    throw new Error(`There is no template ${id}`);
  }
  return template;
}

export async function readTemplate(template: DiagramTemplate): Promise<Diagram> {
  const read = readDiagramFile(await template.loadDocument());
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return read.diagram;
}

export async function issuesOfTemplate(template: DiagramTemplate): Promise<IssueList> {
  const client = startCoreWorker();
  try {
    const bytes = new TextEncoder().encode(await template.loadDocument()).buffer as ArrayBuffer;
    await client.request("open", { bytes });
    return await client.request("validate", {});
  } finally {
    client.close();
  }
}
