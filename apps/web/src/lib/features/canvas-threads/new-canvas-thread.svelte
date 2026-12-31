<!-- What the bubble has before a thread is stored (DS-11.1): what it will be about, and the field alone. -->
<script lang="ts">
  import XIcon from "@lucide/svelte/icons/x";
  import { onMount } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import type { DiscussedObject } from "#lib/features/discussions/discussion-object.ts";
  import type { MessageDraft } from "#lib/features/discussions/message-drafts.svelte.ts";
  import MessageField from "#lib/features/discussions/message-field.svelte";
  import UnsentText from "#lib/features/discussions/unsent-text.svelte";
  import ObjectLabel from "#lib/features/discussions/object-label.svelte";
  import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

  type Props = {
    draft: MessageDraft;
    discussedObject: DiscussedObject;
    /** What can be done instead, once the server did not have its object (DS-05.5). */
    offer?: { sentence: string; label: string; onAccept: () => void } | null;
    /** Why it cannot be sent any more. The typed text stays to be copied. */
    readOnlyReason?: string | null;
    onSend: () => void;
    onClose: () => void;
  };

  let {
    draft,
    discussedObject,
    offer = null,
    readOnlyReason = null,
    onSend,
    onClose,
  }: Props = $props();

  const fieldId = "new-canvas-thread-message";

  onMount(() => document.getElementById(fieldId)?.focus({ preventScroll: true }));
</script>

<div class="flex items-center gap-2 border-b py-1.5 pr-1.5 pl-3 text-sm" data-new-canvas-thread>
  <h2 class="shrink-0 font-medium">{canvasThreadMessages.newThread}</h2>
  <span class="mr-auto min-w-0 text-xs"><ObjectLabel {discussedObject} /></span>
  <Button
    variant="ghost"
    size="icon-sm"
    class="shrink-0 text-muted-foreground"
    title={canvasThreadMessages.close}
    aria-label={canvasThreadMessages.close}
    onclick={onClose}
  >
    <XIcon aria-hidden="true" />
  </Button>
</div>
<div class="min-h-0 overflow-y-auto p-2">
  {#if readOnlyReason === null}
    <MessageField
      {draft}
      {fieldId}
      label={discussionMessages.fields.newThread}
      {offer}
      {onSend}
      onLeaveEmpty={onClose}
    />
  {:else}
    <p class="mb-2 text-xs text-muted-foreground">{readOnlyReason}</p>
    <UnsentText text={draft.text} />
  {/if}
</div>
