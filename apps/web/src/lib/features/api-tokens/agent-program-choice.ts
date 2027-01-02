// The program whose tab was open last in Connect an agent (MC-05.3), remembered in this browser.
import { browserStorage } from "#lib/features/diagrams/saving-preferences.svelte.ts";
import { storageName } from "#lib/storage/storage-names.ts";

import { agentPrograms, type AgentProgram } from "@dbtablesketch/core-protocol/agent-setup-texts";

type RememberingStorage = Pick<Storage, "getItem" | "setItem">;

export const agentProgramStorageKey = storageName("dbtablesketch:agent-program");

/** The remembered program, or the first one when none is, it is unknown or storage is blocked. */
export function readAgentProgram(
  storage: RememberingStorage | null = browserStorage(),
): AgentProgram {
  try {
    const stored = storage?.getItem(agentProgramStorageKey);
    return agentPrograms.find((program) => program === stored) ?? agentPrograms[0];
  } catch {
    return agentPrograms[0];
  }
}

export function rememberAgentProgram(
  program: AgentProgram,
  storage: RememberingStorage | null = browserStorage(),
): void {
  try {
    storage?.setItem(agentProgramStorageKey, program);
  } catch {
    // Blocked or full: the choice holds until the page is left.
  }
}
