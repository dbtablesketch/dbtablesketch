import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { McpReferencePage } from "@/components/reference/mcp-reference-page";
import { pageMetadata } from "@/lib/page-metadata";
import { loadReferenceTexts } from "@/lib/reference/load-reference-files";
import { readToolsReference } from "@/lib/reference/tools-reference";

export const metadata: Metadata = pageMetadata({
  path: "/mcp/",
  title: "MCP server reference",
  description:
    "Connect an AI agent to your own DBTableSketch server through MCP: the settings for each program, and every tool with its arguments.",
});

/** The tools of the shown release's MCP server, and how an agent connects (WS-08.2, WS-08.5). */
export default function McpPage() {
  const { version, mcpToolsText } = loadReferenceTexts();
  // Without the file `scripts/remove-reference-pages.ts` takes away what this renders (WS-08.3).
  if (version === null || mcpToolsText === null) {
    notFound();
  }
  return <McpReferencePage tools={readToolsReference(mcpToolsText)} version={version} />;
}
