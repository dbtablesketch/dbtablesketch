<script lang="ts">
  // What stands where others enter their password (TM-08.9): an account without one signs in at the
  // provider again. It shows once the server asked for it, and takes the focus.
  import { providerSignInMessages } from "#lib/i18n/provider-sign-in-messages.ts";

  import ProviderButton from "./provider-button.svelte";

  type Props = {
    providerName: string;
    isBusy: boolean;
    onSignInAgain: () => void;
  };

  let { providerName, isBusy, onSignInAgain }: Props = $props();

  const labels = providerSignInMessages.account;

  function focusOnShow(paragraph: HTMLParagraphElement) {
    paragraph.focus();
  }
</script>

<div class="grid gap-3 rounded-md border p-3" data-testid="sign-in-again">
  <p class="text-sm wrap-anywhere outline-none" tabindex="-1" {@attach focusOnShow}>
    {labels.signInAgainReason(providerName)}
  </p>
  <ProviderButton
    label={labels.signInAgain(providerName)}
    onclick={onSignInAgain}
    isDisabled={isBusy}
    {isBusy}
  />
</div>
