<!-- The question before a proposal is declined, with a reason or none (PR-04.5), or deleted (PR-06.3). -->
<script lang="ts">
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { proposalMessages } from "#lib/i18n/proposal-messages.ts";

  import { longestDeclineReason, type DecisionProblem, type ProposalQuestion } from "./proposal.ts";

  type Props = {
    isOpen: boolean;
    question: ProposalQuestion;
    onDecline: (reason: string | null) => Promise<DecisionProblem>;
    onDelete: () => Promise<DecisionProblem>;
    onClose: () => void;
    /** Puts the focus where the person goes on, once the dialog is closed. */
    onReturnFocus: () => void;
  };

  let { isOpen, question, onDecline, onDelete, onClose, onReturnFocus }: Props = $props();

  const reasonFieldId = "proposal-decline-reason";
  let reason = $state("");
  let problem = $state<DecisionProblem>(null);
  let isDeciding = $state(false);

  const words = $derived(
    question === "decline" ? proposalMessages.declineDialog : proposalMessages.deleteDialog,
  );
  const reasonLength = $derived([...reason.trim()].length);
  const isTooLong = $derived(question === "decline" && reasonLength > longestDeclineReason);

  // Each question begins anew.
  $effect.pre(() => {
    if (isOpen) {
      reason = "";
      problem = null;
    }
  });

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen && !isDeciding) {
      onClose();
    }
  }

  async function decide() {
    if (isDeciding || isTooLong) {
      return;
    }
    isDeciding = true;
    problem = null;
    const trimmedReason = reason.trim();
    problem = await (question === "decline"
      ? onDecline(trimmedReason === "" ? null : trimmedReason)
      : onDelete());
    isDeciding = false;
    if (problem === null) {
      onClose();
    }
  }
</script>

<Dialog.Root bind:open={() => isOpen, changeOpen}>
  <Dialog.Content
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      onReturnFocus();
    }}
  >
    <Dialog.Header>
      <Dialog.Title>{words.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">{words.text}</Dialog.Description>
    </Dialog.Header>
    {#if question === "decline"}
      <div class="flex flex-col gap-1.5">
        <label for={reasonFieldId} class="text-sm font-medium">
          {proposalMessages.declineDialog.reason}
        </label>
        <textarea
          bind:value={reason}
          id={reasonFieldId}
          dir="auto"
          rows="3"
          aria-invalid={isTooLong}
          aria-describedby="{reasonFieldId}-count"
          class="field-sizing-content max-h-48 min-h-18 w-full resize-none rounded-md border bg-background px-2.5 py-2 text-sm wrap-anywhere focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-invalid:border-destructive"
        ></textarea>
        <p
          id="{reasonFieldId}-count"
          class="text-xs tabular-nums {isTooLong ? 'text-destructive' : 'text-muted-foreground'}"
        >
          {proposalMessages.declineDialog.characterCount(reasonLength, longestDeclineReason)}
        </p>
      </div>
    {/if}
    {#if problem !== null}
      <p role="alert" class="text-xs wrap-anywhere text-destructive">{problem}</p>
    {/if}
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button
            variant="outline"
            {...props}
            aria-disabled={isDeciding}
            class="aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            {proposalMessages.cancel}
          </Button>
        {/snippet}
      </Dialog.Close>
      <!-- Not `disabled` while it runs, which would take the focus from it. -->
      <Button
        variant={question === "delete" ? "destructive" : "default"}
        disabled={isTooLong}
        aria-disabled={isDeciding || isTooLong}
        class="aria-disabled:pointer-events-none aria-disabled:opacity-50"
        onclick={() => void decide()}
      >
        {question === "decline" ? proposalMessages.decline : proposalMessages.delete}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
