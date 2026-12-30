import { mcpAddressOf, tokenVariable } from "@dbtablesketch/core-protocol/agent-setup-texts";

import { exampleServerAddress } from "@/lib/reference/example-server";
import type { ToolReference } from "@/lib/reference/tools-reference";

import { AgentSetupList } from "./agent-setup-list";
import { ErrorCodes, ScopeChip } from "./code-chips";
import { DescriptionText, inlineCodeClassName } from "./description-text";
import { FieldList, ValueRules } from "./field-list";
import { LinkedHeading } from "./linked-heading";
import { ReferenceContents, ReferenceGroup, ReferenceHeader } from "./reference-header";

function ToolSection({ tool }: { tool: ToolReference }) {
  return (
    <section
      aria-labelledby={tool.name}
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 border-t pt-8"
      data-testid="tool"
    >
      <div className="grid gap-3">
        <LinkedHeading level="h3" id={tool.name} className="text-xl font-semibold tracking-tight">
          {tool.title}
        </LinkedHeading>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <code
            className="font-mono text-sm font-semibold [overflow-wrap:anywhere] text-(--tint)"
            data-testid="tool-name"
          >
            {tool.name}
          </code>
          <ScopeChip scope={tool.scope} />
        </p>
        <DescriptionText text={tool.description} />
      </div>
      <div className="grid min-w-0 gap-2">
        <h4 className="text-sm font-semibold">Arguments</h4>
        {tool.input.fields.length === 0 ? (
          <p className="text-sm text-fd-muted-foreground">None.</p>
        ) : (
          <FieldList fields={tool.input.fields} testId="arguments" />
        )}
        <ValueRules value={tool.input} />
      </div>
      {tool.errorCodes.length > 0 && (
        <div className="grid min-w-0 gap-2">
          <h4 className="text-sm font-semibold">Error codes</h4>
          <ErrorCodes codes={tool.errorCodes} />
        </div>
      )}
    </section>
  );
}

/** `/mcp/`: how an agent connects, and every tool of the shown release (WS-08.2, WS-08.5). */
export function McpReferencePage({ tools, version }: { tools: ToolReference[]; version: string }) {
  return (
    <>
      <ReferenceHeader title="MCP server" version={version} subject="MCP server">
        <p>
          An AI agent connects to your server through MCP, and works with the diagrams your token
          opens.
        </p>
      </ReferenceHeader>
      <ReferenceGroup headingId="connect-an-agent" title="Connect an agent">
        <ol className="grid max-w-3xl list-decimal gap-2 pl-5 leading-7 text-fd-muted-foreground">
          <li>
            Make a token on your server&apos;s page{" "}
            <code className={inlineCodeClassName}>/settings/tokens</code>. With the scope{" "}
            <code className={inlineCodeClassName}>read</code> the agent reads your diagrams. With{" "}
            <code className={inlineCodeClassName}>read_write</code> it also makes new ones and
            proposes changes, which a person applies.
          </li>
          <li>
            On the computer the agent runs on, put the token into the environment variable{" "}
            <code className={inlineCodeClassName}>{tokenVariable}</code>. Then start the
            agent&apos;s program again, so it finds the token.
          </li>
          <li>
            Put the text for your program into its file. If the file is there already, add the
            server to it.
          </li>
        </ol>
        <p className="max-w-3xl leading-7 text-fd-muted-foreground">
          Another program connects to{" "}
          <code className={inlineCodeClassName}>{mcpAddressOf(exampleServerAddress)}</code> over
          Streamable HTTP, with the token in the header{" "}
          <code className={inlineCodeClassName}>Authorization: Bearer &lt;token&gt;</code>.
        </p>
        <AgentSetupList />
      </ReferenceGroup>
      <ReferenceGroup headingId="tools" title="Tools">
        <ReferenceContents
          label="Tools"
          entries={tools.map((tool) => ({
            sectionId: tool.name,
            name: tool.name,
            summary: tool.title,
          }))}
        />
        {tools.map((tool) => (
          <ToolSection key={tool.name} tool={tool} />
        ))}
      </ReferenceGroup>
    </>
  );
}
