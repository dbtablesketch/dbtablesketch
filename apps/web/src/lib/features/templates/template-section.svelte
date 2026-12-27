<script lang="ts">
  // The start page's section Templates (TP-01): a card for each. The page that shows it makes and
  // opens the diagram, in the browser or on a server.
  import { messages } from "#lib/i18n/en.ts";

  import { diagramTemplates, type DiagramTemplate } from "./diagram-templates.ts";
  import TemplateCard from "./template-card.svelte";
  import type { TemplateDrawing } from "./template-drawing.ts";
  import templateDrawings from "./template-drawings.json";

  type Props = {
    /** Makes the template's diagram and opens it; it says itself what went wrong. */
    onChoose: (template: DiagramTemplate) => Promise<void>;
  };

  let { onChoose }: Props = $props();

  const drawings: Record<string, TemplateDrawing> = templateDrawings;
  /** The template whose diagram is being made; another choice does nothing meanwhile. */
  let creatingTemplate = $state.raw<DiagramTemplate | null>(null);

  async function choose(template: DiagramTemplate) {
    if (creatingTemplate) {
      return;
    }
    creatingTemplate = template;
    try {
      await onChoose(template);
    } finally {
      creatingTemplate = null;
    }
  }
</script>

<section class="mt-10" aria-labelledby="templates-heading">
  <h2 id="templates-heading" class="text-lg font-semibold tracking-tight">
    {messages.templates.title}
  </h2>
  <p class="mt-1 text-sm text-muted-foreground">{messages.templates.hint}</p>
  <ul
    class="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5"
    aria-label={messages.templates.title}
  >
    {#each diagramTemplates as template (template.id)}
      {@const drawing = drawings[template.id]}
      {#if drawing}
        <li>
          <TemplateCard
            {template}
            {drawing}
            isCreating={creatingTemplate === template}
            onChoose={() => void choose(template)}
          />
        </li>
      {/if}
    {/each}
  </ul>
  <p class="sr-only" role="status">
    {creatingTemplate ? messages.templates.creatingFrom(creatingTemplate.name) : ""}
  </p>
</section>
