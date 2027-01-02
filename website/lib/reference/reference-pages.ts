// The one place that says which reference pages the site has (WS-08.3). Whatever links to one or
// names one asks here: the footer, the docs' sidebar, the sitemap, `/llms.txt` and `/agents.md`.
import { loadReferenceTexts, type ReferenceTexts } from "./load-reference-files";

export type ReferencePage = {
  path: "/api/" | "/mcp/";
  name: string;
  /** What is on the page, as `/llms.txt` says it. */
  description: string;
};

const apiPage: ReferencePage = {
  path: "/api/",
  name: "REST API",
  description:
    "every route of the API of your own server, with its parameters, answers and an example",
};

const mcpPage: ReferencePage = {
  path: "/mcp/",
  name: "MCP server",
  description: "how an AI agent connects to your own server, and every tool it has there",
};

/** The pages these texts make, each from its own file. */
export function referencePagesOf(referenceTexts: ReferenceTexts): ReferencePage[] {
  if (referenceTexts.version === null) {
    return [];
  }
  return [
    ...(referenceTexts.openApiText === null ? [] : [apiPage]),
    ...(referenceTexts.mcpToolsText === null ? [] : [mcpPage]),
  ];
}

/** The pages of the site that is being built. */
export function loadReferencePages(): ReferencePage[] {
  return referencePagesOf(loadReferenceTexts());
}
