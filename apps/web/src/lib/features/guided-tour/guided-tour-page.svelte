<script lang="ts">
  // The guided tour on the real editor (NV-10.2, NV-10.3): a copy of the Online shop, made in the storage
  // that the layout above provides, with the tour over it.
  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import { isServerMode } from "#lib/app-info.ts";
  import { newDiagramAddress } from "#lib/features/diagrams/new-diagram-link.ts";
  import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
  import { noteUnchangedTemplateDiagram } from "#lib/features/diagrams/unchanged-templates.ts";
  import DiagramEditor from "#lib/features/shell/diagram-editor.svelte";
  import { EditorHost, provideEditorHost } from "#lib/features/shell/editor-host.svelte.ts";
  import EditorStatePage from "#lib/features/shell/editor-state-page.svelte";
  import { createDiagramFromTemplate } from "#lib/features/templates/create-diagram-from-template.ts";
  import { diagramTemplates } from "#lib/features/templates/diagram-templates.ts";
  import { countAction } from "#lib/features/usage-analytics/count-action.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useAppStorage, useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { GuidedTour } from "./guided-tour.svelte.ts";
  import TourOverEditor from "./tour-over-editor.svelte";
  import { tourSteps } from "./tour-steps.ts";

  const storage = useAppStorage();
  const place = useDiagramPlace();
  provideEditorHost(new EditorHost(() => page));

  const tour = new GuidedTour(tourSteps({ isOnServer: isServerMode }), () =>
    countAction?.("tour finished"),
  );

  async function openExample(): Promise<string> {
    const template = diagramTemplates.find(({ id }) => id === "online-shop");
    if (!template) {
      throw new Error("The Online shop template is missing.");
    }
    const diagramId = await createDiagramFromTemplate({
      template,
      save: (newDiagramId, bytes, summary) => storage.diagrams.save(newDiagramId, bytes, summary),
      now: currentTimeIso,
    });
    noteUnchangedTemplateDiagram(diagramId, place, storage.rememberedValues);
    countAction?.("tour started");
    return diagramId;
  }
  const opening = openExample();
</script>

{#await opening}
  <EditorStatePage />
{:then diagramId}
  <DiagramEditor {diagramId}>
    {#snippet overEditor()}
      <!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
      <TourOverEditor
        {tour}
        startPagePath={place.listPath}
        onNewDiagram={() => void goto(newDiagramAddress(place.listPath))}
      />
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    {/snippet}
  </DiagramEditor>
{:catch error}
  <EditorStatePage
    problem={{ title: messages.editorStates.failedTitle, text: (error as Error).message }}
  />
{/await}
