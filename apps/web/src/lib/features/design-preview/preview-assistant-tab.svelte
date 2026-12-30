<!-- The AI tab on the preview's diagram: `?show=assistant` and the other names in `fake-chats.ts`. -->
<script lang="ts">
  import AssistantPanel from "#lib/features/assistant/assistant-panel.svelte";
  import { withCanvasShown } from "#lib/features/code-mode/show-canvas-beside-code.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import type { PreviewAssistantChat } from "./preview-assistant-chat.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";

  let { chat }: { chat: PreviewAssistantChat } = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  const findTableId = (tableName: string) =>
    diagram.tables.find((table) => table.name === tableName)?.id ?? null;
</script>

<AssistantPanel
  {chat}
  {findTableId}
  onLocateTable={(tableId) => void withCanvasShown(editor, () => editor.locateTable(tableId))}
/>
