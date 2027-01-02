<script lang="ts">
  // A template on the start page (TP-01.1): a drawing of its tables, its name, a line on it, the
  // database and the number of tables. The name is the button, which covers the whole card, so its
  // text is all of its accessible name. It is no link, since it makes a diagram, and it is never
  // disabled while one is made, so the keyboard's focus stays on it.
  import { tableHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";
  import { messages } from "#lib/i18n/en.ts";

  import type { DiagramTemplate } from "./diagram-templates.ts";
  import { readDrawnBox, type TemplateDrawing } from "./template-drawing.ts";

  type Props = {
    template: DiagramTemplate;
    drawing: TemplateDrawing;
    /** Whether its diagram is being made. */
    isCreating: boolean;
    onChoose: () => void;
  };

  let { template, drawing, isCreating, onChoose }: Props = $props();

  const groups = $derived(drawing.groups.map(readDrawnBox));
  const tables = $derived(drawing.tables.map(readDrawnBox));
</script>

<div
  data-template={template.id}
  class="group relative flex size-full overflow-hidden rounded-lg border bg-card text-left shadow-sm transition hover:border-blueprint/60 hover:shadow-md has-focus-visible:ring-3 has-focus-visible:ring-ring/50 sm:flex-col"
>
  <span
    class="blueprint-grid flex w-28 shrink-0 items-center border-r bg-canvas p-2 sm:w-full sm:border-r-0 sm:border-b sm:p-3"
  >
    <svg
      viewBox="0 0 {drawing.width} {drawing.height}"
      class="h-20 w-full overflow-visible sm:h-24"
      aria-hidden="true"
    >
      {#each groups as group, index (index)}
        <rect
          data-drawn-group
          x={group.x}
          y={group.y}
          width={group.width}
          height={group.height}
          rx="16"
          fill-opacity="0.12"
          style="fill: var(--table-{group.color});"
        />
      {/each}
      {#each tables as table, index (index)}
        <rect
          data-drawn-table
          x={table.x}
          y={table.y}
          width={table.width}
          height={table.height}
          rx="8"
          class="fill-card stroke-border"
          vector-effect="non-scaling-stroke"
        />
        <rect
          x={table.x}
          y={table.y}
          width={table.width}
          height={tableHeaderHeight}
          rx="8"
          style="fill: var(--table-{table.color});"
        />
      {/each}
    </svg>
  </span>
  <span class="flex min-w-0 flex-1 flex-col p-3">
    <button
      type="button"
      aria-describedby="template-{template.id}-summary template-{template.id}-facts"
      aria-busy={isCreating}
      class="cursor-pointer text-left text-sm font-medium group-hover:text-blueprint after:absolute after:inset-0 focus-visible:outline-none"
      onclick={onChoose}
    >
      {template.name}
    </button>
    <span id="template-{template.id}-summary" class="mt-1 text-xs text-muted-foreground">
      {template.summary}
    </span>
    <span
      id="template-{template.id}-facts"
      class="mt-auto pt-2 font-mono text-[11px] text-muted-foreground"
    >
      {#if isCreating}
        {messages.templates.creating}
      {:else}
        {messages.dialectNames[template.dialect]} · {messages.tableCount(template.tableCount)}
      {/if}
    </span>
  </span>
</div>
