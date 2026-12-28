<script lang="ts">
  // Shown above the canvas once the person's session ended while the diagram was open (RT-04.4). All
  // stays on the screen: signing in as the same account in the new tab sends what waits, and with
  // another account the diagram is loaded as theirs or the changes become a copy of their own. The
  // design preview shows it with `?show=signed-out` and `?show=other-account`.
  import { resolve } from "$app/paths";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { peopleMessages } from "#lib/i18n/people-messages.ts";

  import type { SignedOutState } from "./live-access-follower.svelte.ts";

  type Props = {
    signedOut: SignedOutState;
    /** Whether something of the person's is only on this screen. */
    hasUnsavedChanges: boolean;
    /** True while an answer is carried out, so it is not given twice. */
    isBusy?: boolean;
    onReload: () => void;
    onSaveAsCopy: () => void;
  };

  let { signedOut, hasUnsavedChanges, isBusy = false, onReload, onSaveAsCopy }: Props = $props();
  const labels = peopleMessages.sessionEnded;
  const words = $derived(labels[signedOut]);
</script>

<aside
  aria-label={labels.label}
  class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
  data-signed-out={signedOut}
>
  <p role="alert">
    <strong class="font-medium">{words.title}</strong>
    {#if hasUnsavedChanges}{words.changes}{/if}
  </p>
  {#if signedOut === "signed_out"}
    <Button size="sm" href={resolve("/login")} target="_blank">{labels.signIn}</Button>
  {:else}
    <Button size="sm" disabled={isBusy} onclick={onReload}>{labels.reload}</Button>
    <Button size="sm" variant="outline" disabled={isBusy} onclick={onSaveAsCopy}>
      {labels.saveAsCopy}
    </Button>
  {/if}
</aside>
