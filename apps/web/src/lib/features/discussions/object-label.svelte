<!-- What a discussion is about: an icon for its kind and its name, cut to one line. -->
<script lang="ts">
  import GroupIcon from "@lucide/svelte/icons/group";
  import StickyNoteIcon from "@lucide/svelte/icons/sticky-note";
  import TableIcon from "@lucide/svelte/icons/table-2";
  import WorkflowIcon from "@lucide/svelte/icons/workflow";

  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

  import type { DiscussedObject } from "./discussion-object.ts";

  let { discussedObject }: { discussedObject: DiscussedObject } = $props();

  const icons = {
    table: TableIcon,
    group: GroupIcon,
    note: StickyNoteIcon,
    diagram: WorkflowIcon,
  };
  const KindIcon = $derived(icons[discussedObject.kind]);
</script>

<span class="flex min-w-0 items-center gap-1.5" data-discussed-object={discussedObject.kind}>
  <KindIcon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" />
  {#if discussedObject.kind !== "diagram" && discussedObject.isOnCanvas}
    <span class="sr-only">{discussionMessages.objectKinds[discussedObject.kind]}</span>
  {/if}
  <span
    dir="auto"
    title={discussedObject.name}
    class="truncate {discussedObject.kind === 'table' && discussedObject.isOnCanvas
      ? 'font-mono'
      : ''}">{discussedObject.name}</span
  >
</span>
