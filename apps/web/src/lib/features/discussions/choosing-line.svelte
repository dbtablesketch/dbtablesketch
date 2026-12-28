<!--
  The line over the canvas while an object is chosen for a discussion (DS-05.3): what to do, and Cancel.
  It is on the page only meanwhile, and with it the cursor and the input of the mode.
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { DiscussedObjectId } from "#lib/server-api/discussions-client.ts";

  import type { AttachMode } from "./attach-mode.svelte.ts";
  import { listenForChoice, type ChoosingPorts } from "./choosing-input.ts";
  import type { FindObject } from "./discussion-object.ts";

  type Props = {
    attachMode: AttachMode;
    findObject: FindObject;
    mayWrite: boolean;
    isOffline?: boolean;
    tableAtPoint?: ChoosingPorts["tableAtPoint"];
  };

  let {
    attachMode: givenAttachMode,
    findObject,
    mayWrite,
    isOffline = false,
    tableAtPoint,
  }: Props = $props();

  // Read once: with the end of the mode the one who gave it has none any more, before this goes away.
  const attachMode = untrack(() => givenAttachMode);

  const lineId = $props.id();
  let cancelButton = $state<HTMLElement | null>(null);

  /** Back to the menu that the mode came from, unless the person is writing somewhere. */
  function returnFocus(threadId: string | undefined) {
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
    returnFocus(threadId);
  }

  function choose(object: DiscussedObjectId) {
    const threadId = attachMode.thread?.id;
    const found = findObject(object.kind, object.id);
    void attachMode.choose(object, found.state === "there" ? found.name : null);
    returnFocus(threadId);
  }

  $effect(() => {
    const threadId = attachMode.thread?.id;
    if (attachMode.endUnless({ mayWrite, isOffline })) {
      returnFocus(threadId);
    }
  });

  onMount(() => {
    const stopListening = listenForChoice({
      choose,
      cancel,
      tableAtPoint: (clientX, clientY) => tableAtPoint?.(clientX, clientY) ?? null,
    });
    document.body.dataset.choosingObject = "";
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
  <p id={lineId} role="status">{discussionMessages.attaching.choose}</p>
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
      :is(
        [data-column-row],
        [data-relationship-hit],
        .relationship-hit-area,
        [data-discussion-badge]
      )
  ),
  :global(body[data-choosing-object] [data-column-row] *) {
    cursor: not-allowed !important;
  }
</style>
