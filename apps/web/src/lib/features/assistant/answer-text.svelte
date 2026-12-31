<!-- The text of an answer, which can be very long and comes in many small pieces: it is drawn at most 20
  times a second and only so much of it at once, only its last section is read again, and of a text that is there at once each frame draws one
  section more, so no text of any length makes the page wait. One that is there from the start, as in
  a kept chat, is drawn from its end up, where the person is. -->
<script lang="ts">
  import { untrack, type Snippet } from "svelte";

  import AnswerSection from "./answer-section.svelte";
  import {
    elementOfTemplate,
    pressedButtonIn,
    type AnswerButtons,
  } from "./answer-section-drawing.ts";
  import { AnswerSectionReader, mostNewCharacters, textToDrawNext } from "./answer-sections.ts";
  import type { TableNames } from "./named-table.ts";
  import { likelyHeight, skippedOutOfView } from "./skipped-out-of-view.ts";
  import TableNameButton from "./table-name-button.svelte";

  type Props = {
    text: string;
    /** The button below a block of code. Its copies in the answer call `onCopyCode`. */
    copyCodeButton: Snippet;
    onCopyCode: (code: string) => void;
    /** The diagram's tables, whose names locate them (AI-06.6). */
    tableNames: TableNames;
    onLocateTable: (tableId: string) => void;
    /** Changes what is above everything that was drawn, without moving that. */
    growAbove: (change: () => void) => void;
    /** Called once all of the text that was there from the start is on the page. */
    onDrawn: () => void;
  };

  let { text, copyCodeButton, onCopyCode, tableNames, onLocateTable, growAbove, onDrawn }: Props =
    $props();

  const sectionsPerFrame = 1;
  /** New pieces wait so long after the last ones were drawn: each time the last section is read again. */
  const drawingPauseMilliseconds = 50;

  let copyCodeTemplate: HTMLTemplateElement;
  let locateTableTemplate: HTMLTemplateElement;
  let buttons: AnswerButtons | null = null;

  function getButtons(): AnswerButtons {
    buttons ??= {
      copyCode: elementOfTemplate(copyCodeTemplate),
      locateTable: elementOfTemplate(locateTableTemplate),
    };
    return buttons;
  }

  function pressButton(event: MouseEvent) {
    const pressed = pressedButtonIn(event);
    if (pressed === null) {
      return;
    }
    if ("tableId" in pressed) {
      onLocateTable(pressed.tableId);
    } else {
      onCopyCode(pressed.copiedCode);
    }
  }

  const reader = new AnswerSectionReader();
  let drawnText = $state(untrack(() => text));
  /**
   * The answer as it was looked at last, which is drawn to its end before it is looked at again. It grows
   * in small pieces, and at each look the browser makes one text of them, a copy of all of it.
   */
  let seenText = untrack(() => text);
  const sections = $derived(reader.read(drawnText));
  let firstDrawnSection = $state(untrack(() => Math.max(0, sections.length - sectionsPerFrame)));
  /** More than there are once all are drawn, so that a new one is there with the piece that began it. */
  let drawnSectionsEnd = $state(untrack(() => sections.length + sectionsPerFrame));
  /** Below the length, for a text that became another and shorter one. */
  const firstShownSection = $derived(
    Math.min(firstDrawnSection, Math.max(0, sections.length - sectionsPerFrame)),
  );
  let nextFrame: number | null = null;
  let pause: ReturnType<typeof setTimeout> | null = null;
  let piecesDrawnAt = -Infinity;

  $effect(() => {
    const isBehind =
      text !== drawnText || sections.length > drawnSectionsEnd || firstShownSection > 0;
    if (!isBehind || nextFrame !== null || pause !== null) {
      return;
    }
    const pauseLeft = piecesDrawnAt + drawingPauseMilliseconds - performance.now();
    // What came at once, as after a slow connection, goes on in every frame until all of it is drawn.
    const isNearlyDrawn = text.length <= drawnText.length + mostNewCharacters;
    if (text !== drawnText && isNearlyDrawn && pauseLeft > 0) {
      pause = setTimeout(() => {
        pause = null;
        drawInNextFrame();
      }, pauseLeft);
    } else {
      drawInNextFrame();
    }
  });

  function drawInNextFrame() {
    nextFrame = requestAnimationFrame(() => {
      nextFrame = null;
      if (text === drawnText && sections.length <= drawnSectionsEnd) {
        growAbove(() => (firstDrawnSection = Math.max(0, firstShownSection - sectionsPerFrame)));
      } else {
        if (text !== drawnText) {
          piecesDrawnAt = performance.now();
        }
        if (seenText === drawnText) {
          seenText = text;
        }
        drawnText = textToDrawNext(drawnText, seenText);
        drawnSectionsEnd = Math.min(drawnSectionsEnd, sections.length) + sectionsPerFrame;
      }
    });
  }

  $effect(() => {
    if (firstShownSection === 0) {
      untrack(onDrawn);
    }
  });
  $effect(() => () => {
    if (nextFrame !== null) {
      cancelAnimationFrame(nextFrame);
    }
    if (pause !== null) {
      clearTimeout(pause);
    }
  });
</script>

<!-- Before the sections, which make copies of what is in them. -->
<template bind:this={copyCodeTemplate}>{@render copyCodeButton()}</template>
<template bind:this={locateTableTemplate}
  ><TableNameButton name="" tableId="" {onLocateTable} /></template
>
<!-- The buttons in the text have the keyboard's way to press them, and this hears of it. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="flex min-w-0 flex-col gap-2" onclick={pressButton}>
  {#each sections.slice(firstShownSection, drawnSectionsEnd) as section, index (firstShownSection + index)}
    <!-- Without this each new piece has the browser lay out all of a long text again. -->
    <div
      class={sections.length > 1 ? skippedOutOfView : ""}
      style:contain-intrinsic-block-size={likelyHeight(section.text.length)}
    >
      <AnswerSection {section} {tableNames} {getButtons} />
    </div>
  {/each}
</div>
