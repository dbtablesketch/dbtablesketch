<script lang="ts">
  // How much was added, changed and removed, each beside the sign and color it is drawn with, so the
  // counts are the legend. Shared by compare mode's bar (VH-05.2) and the review of changes (PR-03.2).
  import {
    changeColor,
    changeSigns,
    type ChangeMark,
  } from "#lib/features/canvas-ui/change-marks.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  let { counts }: { counts: Record<ChangeMark, number> } = $props();
  const labels = editorMessages.versionHistory.compare;

  const marks = ["added", "changed", "removed"] as const satisfies readonly ChangeMark[];
</script>

{#each marks as mark, markIndex (mark)}{markIndex > 0 ? ", " : ""}<span
    class="inline-flex items-center gap-1.5 {markIndex > 0 ? 'ml-1.5' : ''}"
    ><span
      aria-hidden="true"
      data-legend-sign={changeSigns[mark]}
      class="inline-flex size-4 items-center justify-center rounded-[3px] border font-mono text-xs leading-none font-bold before:content-[attr(data-legend-sign)]"
      style="color: {changeColor(mark)}; border-color: {changeColor(
        mark,
      )}; background: color-mix(in oklab, {changeColor(mark)} 12%, var(--card));"
    ></span>{labels.counts[mark](counts[mark])}</span
  >{/each}
