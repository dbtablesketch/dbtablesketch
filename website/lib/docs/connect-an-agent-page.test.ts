// The page about connecting an agent has the settings the app shows under Connect an agent, for each
// program and with its files, so that the two never differ.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  agentProgramHints,
  agentPrograms,
  agentSetupText,
} from "@dbtablesketch/core-protocol/agent-setup-texts";

const connectAnAgentPage = readFileSync(
  join(import.meta.dir, "..", "..", "..", "docs", "wiki", "ai-and-programs", "connect-an-agent.md"),
  "utf8",
);

/** The part of the page under the heading of this program. */
function programSection(programName: string): string {
  return (
    connectAnAgentPage.split(/^###? /m).find((part) => part.startsWith(`${programName}\n`)) ?? ""
  );
}

/** The settings of a section's one code block, read as its program reads them. */
function settingsIn(section: string): { format: string | undefined; settings: unknown } {
  const [, format, content = ""] = /^```(\w+)\n([\s\S]*?)^```$/m.exec(section) ?? [];
  return { format, settings: format === "toml" ? Bun.TOML.parse(content) : JSON.parse(content) };
}

describe("connect an agent page", () => {
  for (const program of agentPrograms) {
    const setupText = agentSetupText(program, "https://diagrams.example.com");
    test(`WS-03.4 the page has the app's settings for ${setupText.programName}`, () => {
      const section = programSection(setupText.programName);
      const appSettings: unknown =
        setupText.format === "toml"
          ? Bun.TOML.parse(setupText.content)
          : JSON.parse(setupText.content);
      expect(settingsIn(section)).toEqual({ format: setupText.format, settings: appSettings });
      expect(section).toContain(`\`${setupText.projectFile}\``);
      if (setupText.personalFile !== null) {
        expect(section).toContain(`\`${setupText.personalFile}\``);
      }
      expect(section.replace(/\s+/g, " ")).toContain(agentProgramHints[program] ?? "");
    });
  }
});
