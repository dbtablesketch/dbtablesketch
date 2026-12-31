<!-- The question before a message or a whole discussion is deleted (DS-06.5). -->
<script lang="ts">
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

  import type { DiscussionProblem } from "./discussion-problem.ts";
  import ProblemLine from "./problem-line.svelte";
  import type { ThreadWords } from "./thread-words.ts";

  type Props = {
    isOpen: boolean;
    /** What is deleted. */
    kind: "message" | "thread";
    words: ThreadWords["deleteDialog"];
    isDeleting: boolean;
    problem: DiscussionProblem | null;
    onDelete: () => void;
    onClose: () => void;
    /** Puts the focus where the person was, once the dialog is closed. */
    onReturnFocus: () => void;
  };

  let { isOpen, kind, words, isDeleting, problem, onDelete, onClose, onReturnFocus }: Props =
    $props();

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen && !isDeleting) {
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
      <Dialog.Title>{words[kind].title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground"
        >{words[kind].text}</Dialog.Description
      >
    </Dialog.Header>
    {#if problem !== null}
      <ProblemLine {problem} />
    {/if}
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button
            variant="outline"
            {...props}
            aria-disabled={isDeleting}
            class="aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            {discussionMessages.cancel}
          </Button>
        {/snippet}
      </Dialog.Close>
      <!-- Not `disabled`, which would take the focus from it: after a failure it is pressed again. -->
      <Button
        variant="destructive"
        aria-disabled={isDeleting}
        class="aria-disabled:pointer-events-none aria-disabled:opacity-50"
        onclick={() => {
          if (!isDeleting) {
            onDelete();
          }
        }}
      >
        {discussionMessages.delete}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
