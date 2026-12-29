// The tools of one opening of a page or a diagram (MC-08.1). Every opening has a set of its own, so
// what an agent still calls after it has ended is refused, also when the next page or diagram offers
// a tool of the same name.
import type { AgentPage, AgentTool } from "./agent-tool.ts";
import { extraAgentTools } from "./agent-tools-hook.ts";
import { offerTool } from "./browser-tools.ts";
import { fillEmptyDiagram } from "./fill-empty-diagram.ts";
import { getDialectRulesTool } from "./get-dialect-rules.ts";
import { getSchemaTool } from "./get-schema.ts";
import { openSchemaTool, type SchemaOpener } from "./open-schema.ts";
import { suggestChangesTool } from "./suggest-changes.ts";

export class AgentToolSet {
  // Nothing on the page shows it, so it is no state: the effect below would follow itself.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  readonly #offered = new Map<string, { tool: AgentTool; end: AbortController }>();

  /**
   * Offers these tools and takes the others away. A tool that stays is left alone, so a call that is
   * running goes on.
   */
  offer(tools: readonly AgentTool[]): void {
    for (const [name, { tool, end }] of this.#offered) {
      if (!tools.includes(tool)) {
        this.#offered.delete(name);
        end.abort();
      }
    }
    for (const tool of tools) {
      if (!this.#offered.has(tool.name)) {
        const end = new AbortController();
        this.#offered.set(tool.name, { tool, end });
        void offerTool(tool, end.signal);
      }
    }
  }
}

/** Opens a schema where the page has room for it; what makes a new diagram is loaded by a call. */
function schemaOpenerOf(page: AgentPage): SchemaOpener {
  if (page.name === "diagram") {
    return (schema, signal) => fillEmptyDiagram(page, schema, signal);
  }
  return async (schema, signal) => {
    const { openAsNewDiagram } = await import("./open-as-new-diagram.ts");
    return openAsNewDiagram(page, schema, signal);
  };
}

/** Offers the page's tools while they fit what it shows, until the returned function is called. */
export function openAgentTools(page: AgentPage): () => void {
  const toolSet = new AgentToolSet();
  // Made once for each opening: a tool reads what it needs when it is called.
  const extraTools: AgentTool[] = extraAgentTools?.() ?? [];
  const openSchema = openSchemaTool(schemaOpenerOf(page));
  // Reading fits every diagram on the screen, also one that nobody may change here.
  const readingTools =
    page.name === "diagram"
      ? [getSchemaTool(page.reader), getDialectRulesTool(page.reader, page.dialect)]
      : [];
  const suggestChanges = page.name === "diagram" ? suggestChangesTool(page.changeReview) : null;
  const stopFollowing = $effect.root(() => {
    $effect(() => {
      if (page.name === "diagram" && !page.isShown()) {
        toolSet.offer([]);
        return;
      }
      const tools = [...extraTools, ...readingTools];
      if (page.name !== "diagram" || page.isFillable()) {
        tools.push(openSchema);
      }
      if (suggestChanges !== null && page.name === "diagram" && page.isChangeable()) {
        tools.push(suggestChanges);
      }
      toolSet.offer(tools);
    });
  });
  return () => {
    stopFollowing();
    toolSet.offer([]);
  };
}
