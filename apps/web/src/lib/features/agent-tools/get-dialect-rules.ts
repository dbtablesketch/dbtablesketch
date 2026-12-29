// `get_dialect_rules` (MC-08.2): what an agent may write, the column types of a database or the
// format of changes. The types are the core's catalog and the format is the published contract
// (AL-03), so neither is said a second time here.
import type { Dialect } from "@dbtablesketch/core-protocol";
import proposalLimits from "@dbtablesketch/core-protocol/proposal-limits.json";

import { agentToolMessages } from "#lib/i18n/agent-tool-messages.ts";

import { AgentToolError, type AgentTool } from "./agent-tool.ts";
import { readForAgent, type DiagramReader } from "./read-for-agent.ts";
import { dialectOf, dialects } from "./schema-input.ts";

const parts = ["types", "patch"];
const messages = agentToolMessages.getDialectRules;

export function getDialectRulesTool(reader: DiagramReader, openDialect: () => Dialect): AgentTool {
  return {
    name: "get_dialect_rules",
    description: messages.description,
    inputSchema: {
      type: "object",
      properties: {
        part: { type: "string", enum: parts, description: messages.fields.part },
        dialect: { type: "string", enum: dialects, description: messages.fields.dialect },
      },
      required: ["part"],
      additionalProperties: false,
    },
    isReadOnly: true,
    answersWhatPeopleTyped: false,
    run: async (input, signal) => {
      const unknownField = Object.keys(input).find(
        (field) => field !== "part" && field !== "dialect" && (input[field] ?? null) !== null,
      );
      if (unknownField !== undefined) {
        throw new AgentToolError("wrong_input", messages.unknownField(unknownField));
      }
      const dialect = dialectOf(input.dialect ?? null) ?? openDialect();
      if (input.part === "types") {
        return readForAgent(reader, { dialect_types: dialect }, signal);
      }
      if (input.part === "patch") {
        return patchRules();
      }
      throw new AgentToolError("wrong_input", messages.wrongPart(parts));
    },
  };
}

/** The contract as it is published, behind the limits it does not hold. */
async function patchRules(): Promise<string> {
  const { default: contractText } =
    await import("@dbtablesketch/core-protocol/schema-patch-contract.json?raw");
  const introduction = messages.patchIntroduction({
    longestTitle: proposalLimits.longest_title,
    longestMessage: proposalLimits.longest_message,
    largestInputMegabytes: proposalLimits.largest_input_bytes / (1024 * 1024),
  });
  return `${introduction}\n\n${contractText}`;
}
