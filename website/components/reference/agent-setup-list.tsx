import {
  agentProgramHints,
  agentPrograms,
  agentSetupText,
} from "@dbtablesketch/core-protocol/agent-setup-texts";

import { exampleServerAddress } from "@/lib/reference/example-server";

import { ExampleBlock } from "./example-block";
import { LinkedHeading } from "./linked-heading";

/** The settings of each agent's program, the same as the app shows them (WS-08.5). */
export function AgentSetupList() {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
      {agentPrograms.map((program) => {
        const { programName, projectFile, personalFile, content } = agentSetupText(
          program,
          exampleServerAddress,
        );
        const hint = agentProgramHints[program];
        return (
          <section
            key={program}
            aria-labelledby={`setup-${program}`}
            className="grid min-w-0 content-start gap-3 rounded-2xl border bg-fd-card p-4 text-sm"
            data-testid="agent-setup"
            data-program={program}
          >
            <LinkedHeading level="h3" id={`setup-${program}`} className="text-base font-semibold">
              {programName}
            </LinkedHeading>
            <dl className="grid gap-1 [overflow-wrap:anywhere]">
              <div>
                <dt className="inline text-fd-muted-foreground">For one project: </dt>
                <dd className="inline font-mono text-xs">{projectFile}</dd>
              </div>
              {personalFile !== null && (
                <div>
                  <dt className="inline text-fd-muted-foreground">For all your projects: </dt>
                  <dd className="inline font-mono text-xs">{personalFile}</dd>
                </div>
              )}
            </dl>
            <ExampleBlock
              text={content}
              label={`Settings for ${programName}`}
              copyLabel={`Copy the settings for ${programName}`}
              testId="agent-setup-text"
            />
            {hint !== undefined && <p className="text-fd-muted-foreground">{hint}</p>}
          </section>
        );
      })}
    </div>
  );
}
