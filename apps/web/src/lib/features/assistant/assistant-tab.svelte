<!--
  The AI tab of the editor's right panel: loads the panel when it is first shown, says so meanwhile, and
  offers to try again when it did not come.
-->
<script lang="ts">
  import { onDestroy, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import type { EditorAssistant } from "./editor-assistant.svelte.ts";
  import type { NamedGroup, NamedTable } from "./named-table.ts";
  import { ownKeySettingsAddress } from "./own-key-settings-address.ts";

  type Props = {
    assistant: EditorAssistant;
    /** Handed over, since a development build keeps an unused component with all it imports (AI-01.4). */
    words: { loading: string; notLoaded: string; tryAgain: string };
    tables: readonly NamedTable[];
    groups: readonly NamedGroup[];
    onLocateTable: (tableId: string) => void;
  };

  let { assistant, words, tables, groups, onLocateTable }: Props = $props();

  $effect(() => {
    if (assistant.opened === null && !assistant.isLoading && !assistant.hasFailed) {
      untrack(() => void assistant.load());
    }
  });

  onDestroy(() => assistant.opening.noteTabGone());

  // The tab is made anew each time it is shown, and the diagram may have changed since (AI-07.1).
  $effect(() => {
    const chat = assistant.opened?.chat;
    if (chat) {
      untrack(() => void chat.countAgain());
    }
  });
</script>

{#if assistant.opened}
  {@const { AssistantPanel, chat } = assistant.opened}
  <AssistantPanel
    {chat}
    {tables}
    {groups}
    {onLocateTable}
    opening={assistant.opening}
    keySettingsAddress={ownKeySettingsAddress()}
  />
{:else}
  <div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm">
    {#if assistant.hasFailed}
      <p role="alert">{words.notLoaded}</p>
      <Button variant="outline" size="sm" onclick={() => void assistant.load()}>
        {words.tryAgain}
      </Button>
    {:else}
      <p role="status" class="text-muted-foreground">{words.loading}</p>
    {/if}
  </div>
{/if}
