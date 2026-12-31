<!-- A sentence of the core, such as why a change does not fit. A table it names is shown on the canvas with a
  click (AI-06.6). -->
<script lang="ts">
  import type { TableNames } from "./named-table.ts";
  import TableNameButton from "./table-name-button.svelte";

  type Props = {
    sentence: string;
    tableNames: TableNames;
    onLocateTable: (tableId: string) => void;
  };

  let { sentence, tableNames, onLocateTable }: Props = $props();
</script>

{#each tableNames.piecesOf(sentence) as { text, tableId }, position (position)}{#if tableId === null}{text}{:else}<TableNameButton
      name={text}
      {tableId}
      {onLocateTable}
    />{/if}{/each}
