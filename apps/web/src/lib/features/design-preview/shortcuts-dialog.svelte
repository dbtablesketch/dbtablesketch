<script lang="ts">
  // Help > Keyboard shortcuts and Ctrl/Cmd+/ (feature 20): the shared shortcuts sheet
  // (`canvas-ui/shortcuts-sheet`), opened from the preview's state.
  import type { ComponentProps } from "svelte";

  import ShortcutsSheet from "#lib/features/canvas-ui/shortcuts-sheet.svelte";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";

  let { addedSection }: Pick<ComponentProps<typeof ShortcutsSheet>, "addedSection"> = $props();
  const editor = useEditorPreviewState();
</script>

<ShortcutsSheet
  isOpen={editor.isShortcutsDialogOpen}
  {addedSection}
  onOpenChange={(isOpen) => (editor.isShortcutsDialogOpen = isOpen)}
/>
