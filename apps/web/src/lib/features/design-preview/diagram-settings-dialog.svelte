<script lang="ts">
  // File > Diagram settings in the design preview (DM-05.1): the shared view on the preview's own
  // diagram. Apply changes every field as one undo step. Where the preview shows sharing, the diagram is
  // on a server: View access (SH-02.5) is shown, and autosave as it is while the diagram is live (RT-07.2). The defaults only change what the dialog shows for now.
  import {
    areSettingsValuesEqual,
    type DiagramSettingsValues,
  } from "#lib/features/canvas-ui/diagram-settings.ts";
  import DiagramSettingsDialogView from "#lib/features/canvas-ui/diagram-settings-dialog-view.svelte";
  import type { DiagramAccess } from "#lib/features/sharing/diagram-access.svelte.ts";
  import { liveMessages } from "#lib/i18n/live-messages.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { dialectTypes } from "./preview-dialects.ts";

  let { access }: { access: DiagramAccess | null } = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  const values = $derived<DiagramSettingsValues>({
    ...diagram.settings,
    autosaveSeconds: access === null ? null : 20,
    visibility: access?.visibility ?? undefined,
  });

  function applySettings(chosenValues: DiagramSettingsValues) {
    if (chosenValues.visibility !== undefined) {
      void access?.choose(chosenValues.visibility);
    }
    // View access alone is no undo step.
    if (!areSettingsValuesEqual({ ...chosenValues, visibility: values.visibility }, values)) {
      diagram.applySettings({
        name: chosenValues.name,
        description: chosenValues.description,
        relationshipStyle: chosenValues.relationshipStyle,
        defaultTableColor: chosenValues.defaultTableColor,
        defaultColumnType: chosenValues.defaultColumnType,
        areCommentsCollapsed: chosenValues.areCommentsCollapsed,
        codeRelationships: chosenValues.codeRelationships,
      });
    }
    editor.isDiagramSettingsDialogOpen = false;
  }
</script>

<DiagramSettingsDialogView
  isOpen={editor.isDiagramSettingsDialogOpen}
  onOpenChange={(isOpen) => (editor.isDiagramSettingsDialogOpen = isOpen)}
  {values}
  columnTypes={dialectTypes(diagram.dialect)}
  isOnServer={access !== null}
  autosaveNotice={access === null ? null : liveMessages.autosaveWhileLive}
  codeRelationshipsProblem={diagram.schemaPauseReason}
  onApply={applySettings}
/>
