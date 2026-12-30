<script lang="ts">
  // Connect an agent (MC-05.3): what to do first, and for each program the settings to copy, with this
  // server's address and never a token. /settings/tokens and the design preview show it.
  import CopyIcon from "@lucide/svelte/icons/copy";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { tabIndexAfterKey } from "#lib/components/tab-keys.ts";
  import { copyText } from "#lib/features/sharing/copy-text.ts";
  import { connectAnAgentMessages as labels } from "#lib/i18n/connect-an-agent-messages.ts";

  import { readAgentProgram, rememberAgentProgram } from "./agent-program-choice.ts";
  import {
    agentPrograms,
    agentSetupText,
    tokenVariable,
    type AgentProgram,
  } from "@dbtablesketch/core-protocol/agent-setup-texts";

  type Props = {
    /** The address of the server, without `/mcp`. */
    serverAddress: string;
  };

  let { serverAddress }: Props = $props();

  let chosenProgram = $state<AgentProgram>(readAgentProgram());
  const setupText = $derived(agentSetupText(chosenProgram, serverAddress));
  const programHint = $derived(labels.programHints[chosenProgram]);

  function chooseProgram(program: AgentProgram) {
    chosenProgram = program;
    rememberAgentProgram(program);
  }

  function chooseProgramWithKeyboard(event: KeyboardEvent, index: number) {
    const nextProgram =
      agentPrograms[tabIndexAfterKey(event.key, index, agentPrograms.length) ?? -1];
    if (nextProgram !== undefined) {
      event.preventDefault();
      chooseProgram(nextProgram);
      document.getElementById(`agent-tab-${nextProgram}`)?.focus();
    }
  }
</script>

<section
  class="mt-6 rounded-lg border bg-card p-5 shadow-xs sm:p-6"
  aria-labelledby="connect-an-agent-heading"
>
  <h2 id="connect-an-agent-heading" class="text-lg font-semibold tracking-tight">
    {labels.heading}
  </h2>
  <p class="mt-1 text-sm text-muted-foreground">{labels.description}</p>
  <ol class="mt-4 list-decimal space-y-2 pl-5 text-sm">
    <li>{labels.tokenStep}</li>
    <li>
      {labels.variableStep.before}
      <code class="font-mono text-xs wrap-anywhere">{tokenVariable}</code>{labels.variableStep
        .after}
    </li>
    <li>{labels.fileStep}</li>
  </ol>

  <div
    role="tablist"
    aria-label={labels.programs}
    class="mt-4 grid grid-cols-2 gap-1 rounded-md bg-muted p-0.5 sm:grid-cols-4"
  >
    {#each agentPrograms as program, index (program)}
      {@const isChosen = program === chosenProgram}
      <button
        type="button"
        role="tab"
        id="agent-tab-{program}"
        aria-selected={isChosen}
        aria-controls="agent-setup"
        tabindex={isChosen ? 0 : -1}
        class="rounded-sm px-2 py-1 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-sm"
        onclick={() => chooseProgram(program)}
        onkeydown={(event) => chooseProgramWithKeyboard(event, index)}
      >
        {agentSetupText(program, serverAddress).programName}
      </button>
    {/each}
  </div>

  <div
    role="tabpanel"
    id="agent-setup"
    aria-labelledby="agent-tab-{chosenProgram}"
    class="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 text-sm"
  >
    <div class="flex flex-wrap items-end justify-between gap-2">
      <dl class="grid gap-1 wrap-anywhere">
        <div>
          <dt class="inline text-muted-foreground">{labels.projectFile}</dt>
          <dd class="inline font-mono text-xs">{setupText.projectFile}</dd>
        </div>
        {#if setupText.personalFile !== null}
          <div>
            <dt class="inline text-muted-foreground">{labels.personalFile}</dt>
            <dd class="inline font-mono text-xs">{setupText.personalFile}</dd>
          </div>
        {/if}
      </dl>
      <Button
        variant="outline"
        size="sm"
        onclick={() => void copyText(setupText.content, labels.textCopy)}
      >
        <CopyIcon aria-hidden="true" />{labels.copy}
      </Button>
    </div>
    <!-- Wrapped and not scrolled, so all of it is in sight on a small screen. -->
    <pre
      class="rounded-md border bg-muted/50 p-3 font-mono text-xs wrap-anywhere whitespace-pre-wrap"
      role="group"
      aria-label={labels.textLabel(setupText.programName)}
      data-testid="agent-setup-text">{setupText.content}</pre>
    {#if programHint !== undefined}
      <p class="text-muted-foreground">{programHint}</p>
    {/if}
    <p class="text-muted-foreground">{labels.existingFile}</p>
  </div>
</section>
