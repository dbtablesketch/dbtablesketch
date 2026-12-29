<script lang="ts" generics="Token extends ApiToken">
  // Asks before a token is revoked and says what stops working (AP-01.8).
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { apiTokenMessages as labels } from "#lib/i18n/api-token-messages.ts";
  import type { ApiToken } from "#lib/server-api/api-tokens-client.ts";

  import type { ApiTokenRevocation } from "./api-token-revocation.svelte.ts";

  type Props = {
    revocation: ApiTokenRevocation<Token>;
    /** Whose token it is, where that has to be said, and what revoking it does. */
    descriptionOf: (token: Token) => string;
    /** Called once the dialog is gone, to say where the focus goes. */
    onClosed: () => void;
  };

  let { revocation, descriptionOf, onClosed }: Props = $props();

  const token = $derived(revocation.token);
</script>

<!-- Bound by functions, so a dialog whose request runs stays open. -->
<Dialog.Root
  bind:open={
    () => token !== null,
    (isOpen) => {
      if (!isOpen) {
        revocation.cancel();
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
          {descriptionOf(token)}
        </Dialog.Description>
      </Dialog.Header>
      {#if revocation.problem !== null}
        <FormProblem lines={[revocation.problem]} />
      {/if}
      <Dialog.Footer>
        <Button
          variant="outline"
          disabled={revocation.isRunning}
          onclick={() => revocation.cancel()}>{labels.cancel}</Button
        >
        <Button
          variant="destructive"
          disabled={revocation.isRunning}
          aria-busy={revocation.isRunning}
          onclick={() => void revocation.revoke()}
          >{revocation.isRunning ? labels.revoking : labels.revoke}</Button
        >
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
