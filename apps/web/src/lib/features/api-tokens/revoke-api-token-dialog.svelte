<script lang="ts">
  // Asks before a token is revoked and says what stops working (AP-01.8).
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { apiTokenMessages as labels } from "#lib/i18n/api-token-messages.ts";

  import type { ApiTokensState } from "./api-tokens-state.svelte.ts";

  type Props = {
    tokensState: ApiTokensState;
    /** Called once the dialog is gone, to say where the focus goes. */
    onClosed: () => void;
  };

  let { tokensState, onClosed }: Props = $props();

  const token = $derived(tokensState.tokenToRevoke);
</script>

<!-- Bound by functions, so a dialog whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => token !== null,
    (isOpen) => {
      if (!isOpen) {
        tokensState.cancelRevoking();
      }
    }
  }
>
  <Dialog.Content
    class="grid-cols-[minmax(0,1fr)]"
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      onClosed();
    }}
  >
    {#if token !== null}
      <Dialog.Header>
        <Dialog.Title class="wrap-anywhere">{labels.revokeTitle(token.name)}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {tokensState.isExpired(token)
            ? labels.revokeExpiredDescription(token.lastCharacters)
            : labels.revokeDescription(token.lastCharacters)}
        </Dialog.Description>
      </Dialog.Header>
      {#if tokensState.revokeProblem !== null}
        <FormProblem lines={[tokensState.revokeProblem]} />
      {/if}
      <Dialog.Footer>
        <Button
          variant="outline"
          disabled={tokensState.isRevoking}
          onclick={() => tokensState.cancelRevoking()}>{labels.cancel}</Button
        >
        <Button
          variant="destructive"
          disabled={tokensState.isRevoking}
          aria-busy={tokensState.isRevoking}
          onclick={() => void tokensState.revoke()}
          >{tokensState.isRevoking ? labels.revoking : labels.revoke}</Button
        >
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
