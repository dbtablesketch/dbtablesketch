<script lang="ts">
  // Shown above the canvas once the server has another version of the app (RT-04.8). This page cannot
  // send anything any more: what waits is in the recovery draft, and the next page sends it. The design
  // preview shows it with `?show=app-updated`.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { liveMessages } from "#lib/i18n/live-messages.ts";

  type Props = {
    /** Whether something of the person's is only in this browser. */
    hasUnsavedChanges: boolean;
    /** True while the changes are written, so that Reload is not clicked twice. */
    isBusy?: boolean;
    onReload: () => void;
  };

  let { hasUnsavedChanges, isBusy = false, onReload }: Props = $props();
  const labels = liveMessages.appUpdated;
</script>

<aside
  aria-label={labels.label}
  class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
  data-app-updated
>
  <p role="alert">
    <strong class="font-medium">{labels.title}</strong>
    {#if hasUnsavedChanges}{labels.changes}{/if}
  </p>
  <Button size="sm" disabled={isBusy} onclick={onReload}>{labels.reload}</Button>
</aside>
