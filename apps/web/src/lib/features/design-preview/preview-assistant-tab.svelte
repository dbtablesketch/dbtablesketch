<!-- The AI tab on the preview's diagram: `?show=assistant` and the other names in `fake-chats.ts`. -->
<script lang="ts" module>
  import { answerCards } from "#lib/features/assistant/answer-cards-loading.svelte.ts";
  import * as loadedCards from "#lib/features/assistant/answer-cards.ts";

  // The preview is loaded as a whole, so its cards are there from the start.
  answerCards.loaded = loadedCards;
</script>

<script lang="ts">
  import { onDestroy } from "svelte";

  import { resolve } from "$app/paths";

  import type { AssistantOpening } from "#lib/features/assistant/assistant-opening.svelte.ts";
  import AssistantPanel from "#lib/features/assistant/assistant-panel.svelte";
  import { withCanvasShown } from "#lib/features/code-mode/show-canvas-beside-code.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import type { PreviewAssistantChat } from "./preview-assistant-chat.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";

  let { chat, opening }: { chat: PreviewAssistantChat; opening: AssistantOpening } = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  onDestroy(() => opening.noteTabGone());

  const tables = $derived(
    diagram.tables.map((table) => ({
      id: table.id,
      name: table.name,
      schema_name: diagram.schemaNameOf(table),
    })),
  );
</script>

<AssistantPanel
  {chat}
  {tables}
  groups={diagram.groups}
  {opening}
  keySettingsAddress={resolve("/design-preview/own-ai-key/[[state]]", { state: "set" })}
  onLocateTable={(tableId) => void withCanvasShown(editor, () => editor.locateTable(tableId))}
/>
