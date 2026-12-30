<!--
  The AI tab of the editor's right panel: loads the panel when it is first shown, says so meanwhile, and
  offers to try again when it did not come.
-->
<script lang="ts">
  import { untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { assistantCommandMessages } from "#lib/i18n/assistant-command-messages.ts";

  import type { EditorAssistant } from "./editor-assistant.svelte.ts";

  type Props = {
    assistant: EditorAssistant;
    findTableId: (tableName: string) => string | null;
    onLocateTable: (tableId: string) => void;
  };

  let { assistant, findTableId, onLocateTable }: Props = $props();

  $effect(() => {
    if (assistant.opened === null && !assistant.isLoading && !assistant.hasFailed) {
      untrack(() => void assistant.load());
    }
  });
</script>

{#if assistant.opened}
  {@const { AssistantPanel, chat } = assistant.opened}
  <AssistantPanel {chat} {findTableId} {onLocateTable} opening={assistant.opening} />
{:else}
  <div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm">
    {#if assistant.hasFailed}
      <p role="alert">{assistantCommandMessages.notLoaded}</p>
      <Button variant="outline" size="sm" onclick={() => void assistant.load()}>
        {assistantCommandMessages.tryAgain}
      </Button>
    {:else}
      <p role="status" class="text-muted-foreground">{assistantCommandMessages.loading}</p>
    {/if}
  </div>
{/if}
