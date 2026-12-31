<script lang="ts">
  // The question before an account is suspended, unsuspended, made an admin or removed as one (SV-10.3,
  // SV-10.4), or its photo is removed (AC-07.7). What the server refuses is said here, where the person is looking.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { usersMessages as labels } from "#lib/i18n/users-messages.ts";

  import { nameOf, type UsersState } from "./users-state.svelte.ts";

  type Props = {
    usersState: UsersState;
    /** Called once the dialog is gone, to say where the focus goes. */
    onClosed: () => void;
  };

  let { usersState, onClosed }: Props = $props();

  const question = $derived(usersState.question);
</script>

<!-- Bound by functions, so a dialog whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => usersState.isQuestionOpen,
    (isOpen) => {
      if (!isOpen) {
        usersState.closeQuestion();
      }
    }
  }
>
  <Dialog.Content
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      onClosed();
    }}
  >
    {#if question !== null}
      {@const words = labels.changes[question.change]}
      {@const isOwn = question.user.id === usersState.ownUserId}
      <Dialog.Header>
        <Dialog.Title class="wrap-anywhere">
          {isOwn && words.ownTitle !== undefined
            ? words.ownTitle
            : words.title(nameOf(question.user))}
        </Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {isOwn && words.ownDescription !== undefined ? words.ownDescription : words.description}
        </Dialog.Description>
      </Dialog.Header>
      {#if question.problem !== null}
        <FormProblem lines={[question.problem]} />
      {/if}
      <Dialog.Footer>
        <Button
          variant="outline"
          disabled={usersState.isChanging}
          onclick={() => usersState.closeQuestion()}
          >{question.canBeAnswered ? labels.cancel : labels.close}</Button
        >
        {#if question.canBeAnswered}
          <Button
            variant={["suspend", "remove-admin", "remove-photo"].includes(question.change)
              ? "destructive"
              : "default"}
            disabled={usersState.isChanging}
            aria-busy={usersState.isChanging}
            onclick={() => void usersState.answerQuestion()}>{words.action}</Button
          >
        {/if}
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
