<!-- The text of an answer, which can be very long and comes in many small pieces: it is drawn at most once
  in a frame, only its last section is read again, and of a text that is there at once each frame draws a
  few sections more, so no text of any length makes the page wait. -->
<script lang="ts">
  import { untrack, type Snippet } from "svelte";

  import MessageText from "#lib/features/discussions/message-text/message-text.svelte";

  import { AnswerSectionReader } from "./answer-sections.ts";

  type Props = {
    text: string;
    codeBlockActions: Snippet<[code: string]>;
    inlineCode: Snippet<[code: string]>;
  };

  let { text, codeBlockActions, inlineCode }: Props = $props();

  const sectionsPerFrame = 2;

  const reader = new AnswerSectionReader();
  let drawnText = $state(untrack(() => text));
  const sections = $derived(reader.read(drawnText));
  /** More than there are once all are drawn, so that a new one is there with the piece that began it. */
  let mostDrawnSections = $state(sectionsPerFrame);
  let nextFrame: number | null = null;

  $effect(() => {
    const isBehind = text !== drawnText || sections.length > mostDrawnSections;
    if (isBehind && nextFrame === null) {
      nextFrame = requestAnimationFrame(() => {
        nextFrame = null;
        drawnText = text;
        mostDrawnSections = Math.min(mostDrawnSections, sections.length) + sectionsPerFrame;
      });
    }
  });
  $effect(() => () => {
    if (nextFrame !== null) {
      cancelAnimationFrame(nextFrame);
    }
  });
</script>

<div class="flex min-w-0 flex-col gap-2">
  {#each sections.slice(0, mostDrawnSections) as section, index (index)}
    <MessageText nodes={section.nodes} {codeBlockActions} {inlineCode} />
  {/each}
</div>
