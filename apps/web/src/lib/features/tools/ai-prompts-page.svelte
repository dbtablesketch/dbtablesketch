<script lang="ts">
  // The prompts for an AI chat (AL-01): what the chat writes, the database, and the prompt with
  // Copy; below it what to do with the answer. The app and the design preview render it. Nothing a
  // person chooses here is stored or sent.
  import { onDestroy } from "svelte";

  import type { Dialect } from "@dbtablesketch/core-protocol";
  import {
    newDiagramAddress,
    writePrompt,
    type PromptLinkKind,
  } from "@dbtablesketch/core-protocol/link-prompts";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import ImportChoice from "#lib/features/canvas-ui/import-dialog/import-choice.svelte";
  import { aiPromptsMessages as labels } from "#lib/i18n/ai-prompts-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { toolsMessages } from "#lib/i18n/tools-messages.ts";

  import { toolDialects } from "./tool-pages.ts";
  import ToolsPageFrame from "./tools-page-frame.svelte";

  type Props = {
    /** The resolved address of the tools list. */
    toolsHref: string;
    /** The whole address of the app that shows the page, which the prompt's links open (AL-01.2). */
    appAddress: string;
  };

  let { toolsHref, appAddress }: Props = $props();

  const kinds: readonly PromptLinkKind[] = ["ddl", "patch"];
  /** How long the button shows Copied. */
  const copiedMilliseconds = 2000;

  let kind = $state<PromptLinkKind>("ddl");
  let dialect = $state<Dialect>(toolDialects[0]);
  let promptElement = $state<HTMLTextAreaElement>();
  let copyResult = $state<"copied" | "by_hand" | null>(null);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;

  const prompt = $derived(writePrompt(kind, dialect, appAddress));

  onDestroy(() => clearTimeout(copiedTimer));

  function forgetCopy() {
    clearTimeout(copiedTimer);
    copyResult = null;
  }

  function chooseKind(chosenKind: PromptLinkKind) {
    forgetCopy();
    kind = chosenKind;
  }

  function chooseDialect(chosenValue: string) {
    const chosenDialect = toolDialects.find((toolDialect) => toolDialect === chosenValue);
    if (chosenDialect !== undefined) {
      forgetCopy();
      dialect = chosenDialect;
    }
  }

  async function copyPrompt() {
    // Emptied first, so copying again is said again.
    forgetCopy();
    try {
      // There is no clipboard on a server without HTTPS, which is a refusal too.
      await navigator.clipboard.writeText(prompt);
      copyResult = "copied";
      copiedTimer = setTimeout(forgetCopy, copiedMilliseconds);
    } catch {
      copyResult = "by_hand";
      promptElement?.focus();
      promptElement?.select();
    }
  }

  /** The prompt is no longer selected, so the note about it goes. */
  function forgetCopyByHand() {
    if (copyResult === "by_hand") {
      forgetCopy();
    }
  }
</script>

<ToolsPageFrame
  title={labels.title}
  line={labels.line}
  metaDescription={labels.metaDescription}
  back={{ href: toolsHref, label: toolsMessages.allTools }}
>
  <div class="mt-6 flex flex-col gap-6">
    <fieldset class="grid gap-1.5 sm:grid-cols-2">
      <legend class="mb-1.5 text-sm font-medium">{labels.kindHeading}</legend>
      {#each kinds as promptKind (promptKind)}
        <ImportChoice
          name="prompt-kind"
          value={promptKind}
          label={labels.kinds[promptKind].label}
          detail={labels.kinds[promptKind].detail}
          isChosen={kind === promptKind}
          onChoose={() => chooseKind(promptKind)}
        />
      {/each}
    </fieldset>
    <label class="flex flex-wrap items-center gap-2 text-sm">
      <span>{toolsMessages.database}</span>
      <select
        class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        value={dialect}
        onchange={(event) => chooseDialect(event.currentTarget.value)}
      >
        {#each toolDialects as toolDialect (toolDialect)}
          <option value={toolDialect}>{messages.dialectNames[toolDialect]}</option>
        {/each}
      </select>
    </label>

    <section class="flex flex-col gap-2" aria-labelledby="ai-prompt-heading">
      <div class="flex min-h-8 items-center gap-2">
        <h2 id="ai-prompt-heading" class="text-sm font-medium">{labels.prompt}</h2>
        <Button size="sm" class="ml-auto" onclick={copyPrompt}
          >{copyResult === "copied" ? labels.copied : labels.copy}</Button
        >
      </div>
      <textarea
        class="h-96 w-full resize-y rounded-md border bg-background px-2.5 py-2 font-mono text-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        readonly
        spellcheck="false"
        aria-labelledby="ai-prompt-heading"
        data-ai-prompt
        onblur={forgetCopyByHand}
        bind:this={promptElement}
        value={prompt}></textarea>
      <p
        class={copyResult === "by_hand" ? "text-sm text-muted-foreground" : "sr-only"}
        role="status"
        data-copy-status
      >
        {#if copyResult !== null}
          {copyResult === "copied" ? labels.copiedAnnouncement : labels.copyByHand}
        {/if}
      </p>
    </section>

    <section class="max-w-2xl" aria-labelledby="ai-prompt-steps-heading">
      <h2 id="ai-prompt-steps-heading" class="text-lg font-semibold tracking-tight">
        {labels.stepsHeading}
      </h2>
      <ol class="mt-2 flex list-decimal flex-col gap-1 pl-5 text-sm">
        {#each labels.steps as step (step)}
          <li>{step}</li>
        {/each}
      </ol>
    </section>

    <section class="max-w-2xl" aria-labelledby="ai-prompt-long-answer-heading">
      <h2 id="ai-prompt-long-answer-heading" class="text-lg font-semibold tracking-tight">
        {labels.longAnswerHeading}
      </h2>
      <p class="mt-2 text-sm">{labels.longAnswerLine}</p>
      <ol class="mt-2 flex list-decimal flex-col gap-1 pl-5 text-sm">
        <li>{labels.longAnswerSteps.copy}</li>
        <li>
          <!-- eslint-disable svelte/no-navigation-without-resolve -- made from the app's address -->
          <a
            href={newDiagramAddress(dialect, appAddress)}
            class="rounded-sm font-medium underline underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >{labels.longAnswerSteps.open(messages.dialectNames[dialect])}</a
          >.
          <!-- eslint-enable svelte/no-navigation-without-resolve -->
        </li>
        <li>{labels.longAnswerSteps.paste}</li>
      </ol>
    </section>
  </div>
</ToolsPageFrame>
