<script lang="ts">
  // Puts typed code of an earlier page back into the code editor (RT-06.2), as one step that was typed:
  // it is read, its errors are marked, and it is sent once it has none. Shows nothing of its own but
  // what has no place any more.
  import { onMount, untrack } from "svelte";

  import type { LiveUnsentCode } from "@dbtablesketch/core-protocol";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import type { CodePaneState } from "#lib/features/code-mode/code-pane-state.svelte.ts";
  import { liveMessages } from "#lib/i18n/live-messages.ts";

  import { allTypedTexts, placeKeptCode } from "./kept-code.ts";
  import UnplacedCodeDialog from "./unplaced-code-dialog.svelte";

  type Props = {
    kept: LiveUnsentCode;
    code: CodePaneState;
    /** Whether the person may change the code; if not, all of it is only shown. */
    isEditable: boolean;
    /** Brings the code editor on the page. */
    showCode: () => void;
    /** Everything has its place, or was seen. */
    onDone: () => void;
  };

  let { kept, code, isEditable, showCode, onDone }: Props = $props();
  let unplacedTexts = $state.raw<readonly string[]>([]);
  let isPlaced = false;

  onMount(() => {
    if (isEditable) {
      showCode();
    }
  });

  $effect(() => {
    const canType = isEditable && code.problem === null;
    if (!canType || code.sync.hasEditor) {
      untrack(() => place(canType));
    }
  });

  function place(canType: boolean) {
    if (isPlaced) {
      return;
    }
    isPlaced = true;
    const placed = canType
      ? placeKeptCode(kept, code.sync.text())
      : { changes: [], unplacedTexts: allTypedTexts(kept) };
    unplacedTexts = placed.unplacedTexts;
    if (placed.changes.length > 0) {
      code.sync.replace(placed.changes);
      toast(liveMessages.keptCodeBack);
    }
    if (unplacedTexts.length === 0) {
      onDone();
    }
  }
</script>

<UnplacedCodeDialog
  texts={unplacedTexts}
  onClose={() => {
    unplacedTexts = [];
    onDone();
  }}
/>
