<!-- One section of a long answer. Its elements are made by a script and not here
  (`answer-section-drawing.ts`). -->
<script lang="ts">
  import { getAnswerButtons } from "./answer-buttons.ts";
  import { makeSectionDrawing, messageTextClass } from "./answer-section-drawing.ts";
  import type { AnswerSection } from "./answer-sections.ts";
  import type { TableNames } from "./named-table.ts";

  type Props = {
    section: AnswerSection;
    tableNames: TableNames;
  };

  let { section, tableNames }: Props = $props();

  let root: HTMLElement;
  let draw: ReturnType<typeof makeSectionDrawing> | null = null;

  $effect(() => {
    draw ??= makeSectionDrawing(root, getAnswerButtons());
    draw(section, tableNames);
  });
</script>

<div bind:this={root} class={messageTextClass}></div>
