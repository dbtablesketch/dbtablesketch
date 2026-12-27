<script lang="ts">
  // Shown above the canvas once a save was refused because the person's access ended (TM-03.5): what
  // happened, and the two ways to keep the changes that are only on this screen. The editor is
  // read-only from then on. The design preview shows it with `?show=access-lowered` and
  // `?show=access-ended`.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import type { EndedAccess } from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";

  type Props = {
    endedAccess: EndedAccess;
    /** False when the level ended without a save (TM-07.4), so nothing is only on this screen. */
    hasUnsavedChanges?: boolean;
    /** True while the copy is made, so it is not made twice. */
    isBusy?: boolean;
    onSaveAsCopy: () => void;
    onExport: () => void;
  };

  let {
    endedAccess,
    hasUnsavedChanges = true,
    isBusy = false,
    onSaveAsCopy,
    onExport,
  }: Props = $props();
  const labels = peopleMessages.accessEnded;
</script>

<aside
  aria-label={labels.label}
  class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
  data-access-ended={endedAccess}
>
  <p role="alert">
    <strong class="font-medium">{labels[endedAccess]}</strong>
    {#if hasUnsavedChanges}{labels.keepChanges}{/if}
  </p>
  <Button size="sm" disabled={isBusy} onclick={onSaveAsCopy}>{labels.saveAsCopy}</Button>
  <Button size="sm" variant="outline" onclick={onExport}>{labels.export}</Button>
</aside>
