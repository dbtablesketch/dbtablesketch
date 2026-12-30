<!-- The name of a table in an answer, which shows the table on the canvas (AI-06.6). -->
<script lang="ts">
  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  type Props = {
    name: string;
    tableId: string;
    onLocateTable: (tableId: string) => void;
  };

  let { name, tableId, onLocateTable }: Props = $props();
</script>

<button
  type="button"
  title={assistantMessages.showOnCanvas}
  class="rounded-sm bg-blueprint-soft px-1 py-0.5 text-start font-mono text-xs wrap-anywhere text-blueprint underline decoration-dotted underline-offset-2 hover:decoration-solid focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
  data-locates-table={tableId}
  onclick={() => onLocateTable(tableId)}>{name}</button
>
