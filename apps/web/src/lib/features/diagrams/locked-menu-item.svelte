<script lang="ts">
  // A choice in the menu of a saved diagram that would change its document, while that is locked
  // (DM-12.8). Not `disabled`, which the arrow keys pass over: the reason is for everybody.
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { diagramLockMessages } from "#lib/i18n/diagram-lock-messages.ts";

  type Props = { label: string };

  let { label }: Props = $props();
</script>

<DropdownMenu.Item onSelect={(event) => event.preventDefault()}>
  {#snippet child({ props })}
    <div {...props} aria-disabled="true">
      <span class="grid gap-0.5">
        <span class="opacity-60">{label}</span>
        <span class="text-xs text-muted-foreground">{diagramLockMessages.diagramIsLocked}</span>
      </span>
    </div>
  {/snippet}
</DropdownMenu.Item>
