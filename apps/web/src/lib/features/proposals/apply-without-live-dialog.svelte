<!--
  The question before a proposal is applied where no live connection brings the change (PR-04.8): what is
  saved first, that the diagram is loaded again, and which version is the way back.
-->
<script lang="ts">
  import { untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { proposalMessages } from "#lib/i18n/proposal-messages.ts";
  import { nextTask } from "#lib/state/next-task.ts";

  import type { ApplyQuestion } from "./proposal.ts";

  let { question }: { question: ApplyQuestion | null } = $props();

  const words = proposalMessages.applyWithoutLive;
  /** The last one, whose words stay while the dialog goes. */
  let asked = $state.raw<ApplyQuestion | null>(null);
  let focusedBefore: Element | null = null;

  $effect.pre(() => {
    if (question !== null) {
      asked = question;
      untrack(() => (focusedBefore = document.activeElement));
    }
  });

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen) {
      question?.answer(false);
    }
  }

  /** Apply is off while it runs, and the review itself takes the focus then. After a no it is on again. */
  async function returnFocus(event: Event) {
    event.preventDefault();
    await nextTask();
    if (focusedBefore instanceof HTMLButtonElement && !focusedBefore.disabled) {
      focusedBefore.focus();
    } else {
      document.querySelector<HTMLElement>("[data-change-review]")?.focus();
    }
  }
</script>

<Dialog.Root bind:open={() => question !== null, changeOpen}>
  <Dialog.Content onCloseAutoFocus={(event) => void returnFocus(event)}>
    <Dialog.Header>
      <Dialog.Title>{words.title}</Dialog.Title>
      <Dialog.Description class="flex flex-col gap-2 text-sm wrap-anywhere text-muted-foreground">
        {#if asked?.hasUnsavedChanges}
          <span>{words.savedFirst}</span>
        {/if}
        <span>{words.loadedAgain(proposalMessages.versionBefore(asked?.title ?? ""))}</span>
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props}>{proposalMessages.cancel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button onclick={() => question?.answer(true)}>
        {asked?.hasUnsavedChanges ? words.saveAndApply : words.apply}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
