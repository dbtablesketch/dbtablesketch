<script lang="ts">
  // The guided tour on the real editor (NV-10.2, NV-10.3): a copy of the Online shop, made in the storage
  // that the layout above provides, with the tour's steps over it.
  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import { newDiagramAddress } from "#lib/features/diagrams/new-diagram-link.ts";
  import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
  import { noteUnchangedTemplateDiagram } from "#lib/features/diagrams/unchanged-templates.ts";
  import DiagramEditor from "#lib/features/shell/diagram-editor.svelte";
  import { EditorHost, provideEditorHost } from "#lib/features/shell/editor-host.svelte.ts";
  import EditorStatePage from "#lib/features/shell/editor-state-page.svelte";
  import { createDiagramFromTemplate } from "#lib/features/templates/create-diagram-from-template.ts";
  import { diagramTemplates } from "#lib/features/templates/diagram-templates.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useAppStorage, useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { GuidedTour } from "./guided-tour.svelte.ts";
  import GuidedTourView from "./guided-tour-view.svelte";
  import type { TourStage } from "./tour-stage.ts";
  import { tourSteps, type TourStop } from "./tour-steps.ts";

  const storage = useAppStorage();
  const place = useDiagramPlace();
  provideEditorHost(new EditorHost(() => page));

  /** What the real editor shows by itself and has marked; the other steps are left out. */
  const stopsInEditor: readonly TourStop[] = ["tables", "file-menu", "issues", "saving"];
  const tour = new GuidedTour(
    tourSteps({ isOnServer: false }).filter((step) => stopsInEditor.includes(step.stop)),
  );
  /** These steps open nothing, so there is nothing to put back either. */
  const stage: TourStage = { show: () => undefined, restore: () => undefined };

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
    return diagramId;
  }
  const opening = openExample();
</script>

{#await opening}
  <EditorStatePage />
{:then diagramId}
  <DiagramEditor {diagramId} />
  <!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
  <GuidedTourView
    {tour}
    {stage}
    startPagePath={place.listPath}
    onNewDiagram={() => void goto(newDiagramAddress(place.listPath))}
  />
  <!-- eslint-enable svelte/no-navigation-without-resolve -->
{:catch error}
  <EditorStatePage
    problem={{ title: messages.editorStates.failedTitle, text: (error as Error).message }}
  />
{/await}
