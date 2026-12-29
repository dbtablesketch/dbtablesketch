<script lang="ts">
  // Take to your AI (AI-10): what of the diagram to take, a question, and the text for a chat with
  // Copy. The app and the design preview render it. Nothing here is stored or sent (AI-10.3).
  import type { Scope } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { onDestroy, untrack } from "svelte";

  import { takeToAiMessages as labels } from "#lib/i18n/take-to-ai-messages.ts";

  import type { SelectionToTake, TakeToAiSource } from "./take-to-ai-source.ts";
  import { TakeToAiState } from "./take-to-ai-state.svelte.ts";

  type Props = {
    source: TakeToAiSource;
    selection: SelectionToTake;
    tableTotal: number;
    /** Another number after every change of the diagram. */
    revision: number;
    isOpen: boolean;
    onClose: () => void;
  };
  type ScopeName = "selection" | "diagram";

  let { source, selection, tableTotal, revision, isOpen, onClose }: Props = $props();

  /** How long the button shows Copied. */
  const copiedMilliseconds = 2000;

  const takeToAi = new TakeToAiState(() => source);
  /** What the person chose since the dialog opened; before that, what is selected goes first. */
  let chosenScope = $state<ScopeName | null>(null);
  let questionElement = $state<HTMLTextAreaElement | null>(null);
  let textElement = $state<HTMLElement | null>(null);
  let copyResult = $state<"copied" | "by_hand" | null>(null);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  /** The diagram's revision the text was last asked for at. */
  let askedRevision = -1;

  const hasSelection = $derived(selection.ids.length > 0);
  const scope = $derived<ScopeName>(hasSelection ? (chosenScope ?? "selection") : "diagram");
  /** As text, so that the same ids in a new list are no other scope. */
  const scopeText = $derived(
    JSON.stringify(
      scope === "selection"
        ? ({ ids: [...selection.ids] } satisfies Scope)
        : ("all" satisfies Scope),
    ),
  );
  const tableCount = $derived(scope === "selection" ? selection.tableCount : tableTotal);
  const selectionDetail = $derived(
    [
      { count: selection.tableCount, label: labels.tableCount },
      { count: selection.groupCount, label: labels.groupCount },
      { count: selection.noteCount, label: labels.noteCount },
    ]
      .filter(({ count }) => count > 0)
      .map(({ count, label }) => label(count))
      .join(", "),
  );
  const scopeChoices = $derived<
    { value: ScopeName; label: string; detail: string; isAvailable: boolean }[]
  >([
    {
      value: "selection",
      label: labels.scopes.selection,
      detail: hasSelection ? selectionDetail : labels.nothingSelected,
      isAvailable: hasSelection,
    },
    {
      value: "diagram",
      label: labels.scopes.diagram,
      detail: labels.tableCount(tableTotal),
      isAvailable: true,
    },
  ]);

  $effect(() => {
    if (!isOpen) {
      chosenScope = null;
      return;
    }
    const scopeToShow = JSON.parse(scopeText) as Scope;
    untrack(() => {
      askedRevision = revision;
      takeToAi.show(scopeToShow);
    });
    return () => takeToAi.stop();
  });

  $effect(() => {
    if (isOpen && revision !== askedRevision) {
      askedRevision = revision;
      untrack(() => takeToAi.noteChange());
    }
  });

  // Copied is said of the text that is shown, not of the one before.
  $effect(() => {
    void takeToAi.textParts;
    void isOpen;
    untrack(forgetCopy);
  });

  onDestroy(() => clearTimeout(copiedTimer));

  function forgetCopy() {
    clearTimeout(copiedTimer);
    copyResult = null;
  }

  async function copy() {
    const { textParts } = takeToAi;
    if (textParts === null) {
      return;
    }
    // Emptied first, so copying again is said again.
    forgetCopy();
    try {
      // The text is there already, so the click still counts for browsers that ask for one. There
      // is no clipboard on a server without HTTPS, which is a refusal too.
      await navigator.clipboard.writeText(textParts.join(""));
      copyResult = "copied";
      copiedTimer = setTimeout(forgetCopy, copiedMilliseconds);
    } catch {
      copyResult = "by_hand";
      textElement?.focus();
      if (textElement) {
        getSelection()?.selectAllChildren(textElement);
      }
    }
  }
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onClose();
    }
  }}
>
  <Dialog.Content
    data-take-to-ai
    class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
    onOpenAutoFocus={(event) => {
      event.preventDefault();
      questionElement?.focus();
    }}
  >
    <Dialog.Header class="border-b p-4 pr-12">
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description}
      </Dialog.Description>
    </Dialog.Header>

    <!-- Positioned, so the choices' hidden inputs scroll in here and not the dialog's title away. -->
    <div class="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <fieldset class="grid gap-1.5 sm:grid-cols-2">
        <legend class="mb-1.5 text-sm font-medium">{labels.scopeHeading}</legend>
        {#each scopeChoices as choice (choice.value)}
          <label
            class="flex cursor-pointer flex-col rounded-md border bg-background px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-disabled:cursor-not-allowed has-disabled:opacity-60 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&:not(:has(:disabled))]:hover:bg-accent"
          >
            <input
              type="radio"
              class="sr-only"
              name="take-to-ai-scope"
              value={choice.value}
              checked={scope === choice.value}
              disabled={!choice.isAvailable}
              onchange={() => (chosenScope = choice.value)}
            />
            <span class="font-medium">{choice.label}</span>
            <span class="text-xs text-muted-foreground">{choice.detail}</span>
          </label>
        {/each}
      </fieldset>

      <label class="flex flex-col gap-1.5 text-sm">
        <span class="font-medium">{labels.question}</span>
        <textarea
          class="h-20 w-full shrink-0 resize-y rounded-md border bg-background px-2.5 py-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          placeholder={labels.questionPlaceholder}
          bind:this={questionElement}
          bind:value={takeToAi.question}></textarea>
      </label>

      <section class="flex flex-col gap-1.5" aria-labelledby="take-to-ai-text-heading">
        <h3 id="take-to-ai-text-heading" class="text-sm font-medium">{labels.textHeading}</h3>
        <!-- Not a text field: one with the schema of thousands of tables is laid out anew with
             every letter of the question. -->
        <div
          role="textbox"
          tabindex="0"
          aria-readonly="true"
          aria-multiline="true"
          aria-labelledby="take-to-ai-text-heading"
          aria-busy={takeToAi.textParts === null && takeToAi.problem === null}
          class="h-56 overflow-y-auto rounded-md border bg-background px-2.5 py-2 font-mono text-xs wrap-anywhere whitespace-pre-wrap focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          data-take-to-ai-text
          bind:this={textElement}
        >
          {#each takeToAi.textParts ?? [] as textPart, index (index)}<div>{textPart}</div>{/each}
        </div>
        {#if takeToAi.problem !== null}
          <p class="text-sm text-destructive" role="alert">{takeToAi.problem}</p>
        {/if}
      </section>
    </div>

    <div
      class="flex flex-col gap-3 border-t bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="flex min-w-0 flex-col gap-1 text-sm">
        <p data-take-to-ai-size>
          {labels.tableCount(tableCount)}{#if takeToAi.tokenCount !== null}, {labels.tokens(
              takeToAi.tokenCount,
            )}{/if}
        </p>
        <p
          class={copyResult === "copied" ? "sr-only" : "text-xs text-muted-foreground"}
          role="status"
          data-copy-status
        >
          {#if copyResult !== null}
            {copyResult === "copied" ? labels.copiedAnnouncement : labels.copyByHand}
          {:else if takeToAi.textParts === null && takeToAi.problem === null}
            {labels.writing}
          {/if}
        </p>
      </div>
      <div class="flex shrink-0 justify-end gap-2">
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.close}</Button>
          {/snippet}
        </Dialog.Close>
        <Button disabled={takeToAi.textParts === null} onclick={copy}>
          {copyResult === "copied" ? labels.copied : labels.copy}
        </Button>
      </div>
    </div>
  </Dialog.Content>
</Dialog.Root>
