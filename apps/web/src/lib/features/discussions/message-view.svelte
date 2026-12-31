<!--
  One message (DS-10.1): who wrote it and when, "edited", and its text as elements. Its menu has only
  what the person may do (DS-06.6). While it is being changed the field stands in place of the text.
-->
<script lang="ts">
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import PersonAvatar from "#lib/components/person-avatar.svelte";
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { DiscussionMessage } from "#lib/server-api/discussions-client.ts";

  import type { MessageDraft } from "./message-drafts.svelte.ts";
  import MessageField from "./message-field.svelte";
  import MessageText from "./message-text/message-text.svelte";
  import { readMessage } from "./message-text/read-message.ts";
  import MessageTime from "./message-time.svelte";
  import { whenSeen } from "./seen-messages.ts";
  import { describeExactMessageTime } from "./thread-times.ts";

  type Props = {
    message: DiscussionMessage;
    now: Date;
    /** Whose mentions are marked as their own (DS-09.1). */
    readerId: string;
    /** To be called when its end is seen; left out where nothing waits for that. */
    onSeen?: () => void;
    /** The new text while it is being changed, else null. */
    change: MessageDraft | null;
    /** Each is left out where the person may not do it. */
    onStartChange?: () => void;
    onDelete?: () => void;
    /** Answers whether the new text was stored. */
    onSaveChange: () => Promise<boolean>;
    onCancelChange: () => void;
  };

  let {
    message,
    now,
    readerId,
    onSeen,
    change,
    onStartChange,
    onDelete,
    onSaveChange,
    onCancelChange,
  }: Props = $props();

  const authorName = $derived(message.author?.name ?? discussionMessages.deletedAccount);
  const nodes = $derived(
    message.text === null ? [] : readMessage(message.text, message.mentions, readerId),
  );
  /** The bubble and the panel can both show the message. */
  const viewId = $props.id();
  const fieldId = `discussion-change-${viewId}`;
  let messageItem = $state<HTMLElement | null>(null);
  let menuButton = $state<HTMLElement | null>(null);
  /** The menu gives the focus to the field it opened. */
  let isFieldWanted = false;

  function startChange() {
    isFieldWanted = true;
    onStartChange?.();
  }

  /** The field goes away with the change, and the focus back to the menu it came from. */
  async function saveChange() {
    const hadFocus = isFocusInMessage();
    if (await onSaveChange()) {
      await tick();
      if (hadFocus && (document.activeElement === document.body || isFocusInMessage())) {
        menuButton?.focus();
      }
    }
  }

  function cancelChange() {
    onCancelChange();
    menuButton?.focus();
  }

  const isFocusInMessage = () => messageItem?.contains(document.activeElement) ?? false;

  function focusAfterMenu(event: Event) {
    if (isFieldWanted) {
      isFieldWanted = false;
      event.preventDefault();
      const field = document.getElementById(fieldId);
      field?.focus();
      // With its buttons, which the focus alone leaves below the edge.
      field?.closest("form")?.scrollIntoView({ block: "nearest" });
    }
  }
</script>

<li
  bind:this={messageItem}
  class="relative flex flex-col gap-1 px-3 py-2.5"
  data-discussion-message={message.id}
>
  <div class="flex min-h-6 items-start gap-1">
    <span class="mr-1 flex">
      <PersonAvatar
        name={message.author?.name ?? ""}
        photoAddress={message.author?.photoAddress ?? null}
        size="small"
      />
    </span>
    <p class="min-w-0 flex-1 text-xs leading-6 text-muted-foreground">
      <span dir="auto" class="font-medium wrap-anywhere text-foreground" data-message-author
        >{authorName}</span
      >
      · <MessageTime at={message.createdAt} {now} />
      {#if message.editedAt !== null}
        · <span title={describeExactMessageTime(message.editedAt)}>{discussionMessages.edited}</span
        >
      {/if}
    </p>
    {#if onStartChange || onDelete}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger>
          {#snippet child({ props })}
            <Button
              {...props}
              bind:ref={menuButton}
              variant="ghost"
              size="icon-xs"
              class="text-muted-foreground"
              aria-label={discussionMessages.messageActions(authorName)}
              data-message-menu
            >
              <EllipsisIcon aria-hidden="true" />
            </Button>
          {/snippet}
        </DropdownMenu.Trigger>
        <DropdownMenu.Content align="end" class="w-36" onCloseAutoFocus={focusAfterMenu}>
          {#if onStartChange}
            <DropdownMenu.Item onSelect={startChange}>{discussionMessages.change}</DropdownMenu.Item
            >
          {/if}
          {#if onDelete}
            <DropdownMenu.Item variant="destructive" onSelect={onDelete}>
              {discussionMessages.delete}
            </DropdownMenu.Item>
          {/if}
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    {/if}
  </div>
  {#if message.text === null}
    <p class="text-sm text-muted-foreground italic">{discussionMessages.messageDeleted}</p>
  {:else if change !== null}
    <MessageField
      draft={change}
      {fieldId}
      label={discussionMessages.fields.change}
      sendLabel={discussionMessages.save}
      hint={change.text.trim() === "" ? discussionMessages.emptyMessage : null}
      onSend={() => void saveChange()}
      onCancel={cancelChange}
      onLeaveEmpty={cancelChange}
    />
  {:else}
    <MessageText {nodes} />
  {/if}
  {#if onSeen}
    <!-- Its end, which takes no space of its own. -->
    <div aria-hidden="true" class="absolute bottom-0 h-px w-px" {@attach whenSeen(onSeen)}></div>
  {/if}
</li>
