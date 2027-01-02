<!--
  The line over the canvas while an object is chosen for a discussion (DS-05.3), or a table or a group for
  a pin (DS-13.3): what to do, and Cancel.
  It is on the page only meanwhile, and with it the cursor and the input of the mode.
-->
<script lang="ts">
  import { onMount, tick, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import type { PinMoves } from "#lib/features/canvas-threads/move-pin.svelte.ts";
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { DiscussedObjectId } from "#lib/server-api/discussions-client.ts";

  import type { AttachMode } from "./attach-mode.svelte.ts";
  import { listenForChoice, type ChoosingPorts } from "./choosing-input.ts";
  import type { FindObject } from "./discussion-object.ts";
  import type { ThreadWords } from "./thread-words.ts";

  type Props = {
    attachMode: AttachMode;
    findObject: FindObject;
    mayWrite: boolean;
    isOffline?: boolean;
    tableAtPoint?: ChoosingPorts["tableAtPoint"];
    words?: Pick<ThreadWords, "attaching">;
    /** What connects the chosen object with the pin, when it is chosen for one. */
    pinMoves?: PinMoves | undefined;
  };

  let {
    attachMode: givenAttachMode,
    findObject,
    mayWrite,
    isOffline = false,
    tableAtPoint,
    words = discussionMessages,
    pinMoves: givenPinMoves,
  }: Props = $props();

  // Read once: with the end of the mode the one who gave it has none any more, before this goes away.
  const attachMode = untrack(() => givenAttachMode);
  const pinMoves = untrack(() => givenPinMoves);

  const lineId = $props.id();
  let cancelButton = $state<HTMLElement | null>(null);

  /** Back to the menu that the mode came from, unless the person is writing somewhere. */
  async function returnFocus(threadId: string | undefined) {
    if (pinMoves !== undefined) {
      // The bubble beside the pin is hidden meanwhile, and nothing in it can have the focus.
      await tick();
    }
    if (document.activeElement?.matches("input, textarea, [contenteditable=true]")) {
      return;
    }
    document
      .querySelector<HTMLElement>(
        `[data-discussion-thread="${CSS.escape(threadId ?? "")}"] [data-thread-menu]`,
      )
      ?.focus();
  }

  function cancel() {
    const threadId = attachMode.thread?.id;
    attachMode.cancel();
    void returnFocus(threadId);
  }

  function choose(object: DiscussedObjectId, clicked: MouseEvent | null) {
    const threadId = attachMode.thread?.id;
    if (pinMoves === undefined) {
      const found = findObject(object.kind, object.id);
      void attachMode.choose(object, found.state === "there" ? found.name : null);
    } else if (threadId !== undefined) {
      attachMode.cancel();
      void pinMoves.connect(threadId, object, clicked);
    }
    void returnFocus(threadId);
  }

  $effect(() => {
    const threadId = attachMode.thread?.id;
    if (attachMode.endUnless({ mayWrite, isOffline })) {
      void returnFocus(threadId);
    }
  });

  onMount(() => {
    const stopListening = listenForChoice({
      choose,
      cancel,
      tableAtPoint: (clientX, clientY) => tableAtPoint?.(clientX, clientY) ?? null,
      objectAtPoint: pinMoves && ((clicked) => pinMoves.objectAt(clicked)),
      canChoose: pinMoves && ((object) => pinMoves.canConnectTo(object)),
    });
    document.body.dataset.choosingObject = pinMoves === undefined ? "" : "pin";
    // From here Tab goes on to the objects of the canvas.
    cancelButton?.focus({ preventScroll: true });
    return () => {
      delete document.body.dataset.choosingObject;
      stopListening();
      // The canvas can go away by itself, as in the view Code.
      attachMode.cancel();
    };
  });
</script>

<div
  data-choosing-line
  class="absolute top-15 left-1/2 z-30 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-lg border border-blueprint bg-card py-1 pr-1 pl-3 text-xs shadow-md"
>
  <p id={lineId} role="status">{words.attaching.choose}</p>
  <Button
    bind:ref={cancelButton}
    variant="outline"
    size="xs"
    aria-describedby={lineId}
    onclick={cancel}
  >
    {discussionMessages.cancel}
  </Button>
</div>

<style>
  /* What can be chosen has the crosshair, and what cannot says so. */
  :global(body[data-choosing-object] :is([data-table-node], [data-note-node], [data-group-header])),
  :global(
    body[data-choosing-object]
      :is([data-table-node], [data-note-node], [data-group-header])
      :not([data-column-row], [data-column-row] *)
  ),
  :global(body[data-choosing-object] :is([data-list-table], [data-list-group])) {
    cursor: crosshair !important;
  }
  :global(
    body[data-choosing-object]
      :is([data-column-row], [data-relationship-hit], .relationship-hit-area, [data-canvas-badge])
  ),
  :global(body[data-choosing-object] [data-column-row] *) {
    cursor: not-allowed !important;
  }
  /* A pin has its place where the click is, also on a column, and is on no note. */
  :global(
    body[data-choosing-object="pin"][data-choosing-object]
      :is([data-column-row], [data-column-row] *)
  ) {
    cursor: crosshair !important;
  }
  :global(
    body[data-choosing-object="pin"][data-choosing-object] :is([data-note-node], [data-note-node] *)
  ) {
    cursor: not-allowed !important;
  }
</style>
