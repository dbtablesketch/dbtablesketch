<!-- One section of a long answer. Its elements are made by a script and not here
  (`answer-section-drawing.ts`). -->
<script lang="ts">
  import {
    AnswerSectionDrawing,
    messageTextClass,
    type AnswerButtons,
  } from "./answer-section-drawing.ts";
  import type { AnswerSection } from "./answer-sections.ts";
  import type { TableNames } from "./named-table.ts";

  type Props = {
    section: AnswerSection;
    tableNames: TableNames;
    /** Asked for once the section is on the page. */
    getButtons: () => AnswerButtons;
  };

  let { section, tableNames, getButtons }: Props = $props();

  let root: HTMLElement;
  let drawing: AnswerSectionDrawing | null = null;

  $effect(() => {
    drawing ??= new AnswerSectionDrawing(root, getButtons(), tableNames);
    drawing.draw(section, tableNames);
  });
</script>

<div bind:this={root} class={messageTextClass}></div>
