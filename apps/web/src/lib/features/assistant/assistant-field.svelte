<!-- The field for a message to the assistant (AI-01.7): Enter sends and Shift+Enter makes a line. While an
  answer runs Stop stands in place of Send, and the next message can be typed. -->
<script lang="ts">
  import SquareIcon from "@lucide/svelte/icons/square";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import {
    canBeSent,
    longestMessage,
    shownCharacterCount,
  } from "#lib/features/discussions/message-length.ts";
  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  import { isNewChatCommand } from "./assistant-chat.ts";

  type Props = {
    text: string;
    isAnswering: boolean;
    /** Why no message can be sent now, though one can be typed. */
    limitReason: string | null;
    /** What went wrong with the message that is back in the field. */
    problem: string | null;
    onSend: () => void;
    onStop: () => void;
  };

  let { text = $bindable(), isAnswering, limitReason, problem, onSend, onStop }: Props = $props();

  const fieldId = "assistant-message-field";
  let field = $state<HTMLTextAreaElement | null>(null);
  const characterCount = $derived(shownCharacterCount(text));
  const isTooLong = $derived(characterCount !== null && characterCount > longestMessage);
  const isSendable = $derived(
    !isAnswering && canBeSent(text) && (limitReason === null || isNewChatCommand(text)),
  );
  const descriptionIds = $derived(
    [
      `${fieldId}-hint`,
      ...(limitReason === null ? [] : [`${fieldId}-limit`]),
      ...(characterCount === null ? [] : [`${fieldId}-count`]),
    ].join(" "),
  );

  export function focus() {
    field?.focus();
  }

  /** To write on behind what is in the field. */
  export function focusEnd() {
    field?.focus();
    field?.setSelectionRange(field.value.length, field.value.length);
  }

  function send() {
    if (isSendable) {
      // The button that was pressed goes away.
      field?.focus();
      onSend();
    }
  }

  function stop() {
    field?.focus();
    onStop();
  }

  function handleKey(event: KeyboardEvent) {
    // Enter also ends a word of an input method, which is not meant for the field.
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      send();
    }
  }
</script>

<form
  class="flex flex-col gap-1.5"
  onsubmit={(event) => {
    event.preventDefault();
    send();
  }}
>
  {#if problem !== null}
    <div role="alert" class="flex flex-col items-start gap-1.5 text-xs" data-assistant-problem>
      <p class="wrap-anywhere text-destructive">{problem}</p>
      <Button variant="outline" size="xs" disabled={!isSendable} onclick={send}>
        {assistantMessages.tryAgain}
      </Button>
    </div>
  {/if}
  <label for={fieldId} class="text-xs font-medium text-muted-foreground">
    {assistantMessages.field}
  </label>
  <textarea
    bind:this={field}
    bind:value={text}
    id={fieldId}
    dir="auto"
    rows="3"
    aria-invalid={isTooLong}
    aria-describedby={descriptionIds}
    class="field-sizing-content max-h-48 min-h-18 w-full resize-none rounded-md border bg-background px-2.5 py-2 text-sm wrap-anywhere focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-invalid:border-destructive"
    onkeydown={handleKey}></textarea>
  <p id="{fieldId}-hint" class="text-xs text-muted-foreground">{assistantMessages.fieldHint}</p>
  {#if limitReason !== null}
    <p id="{fieldId}-limit" class="text-xs" data-assistant-limit>{limitReason}</p>
  {/if}
  <div class="flex items-center justify-end gap-1.5">
    {#if characterCount !== null}
      <p
        id="{fieldId}-count"
        class="mr-auto text-xs tabular-nums {isTooLong
          ? 'text-destructive'
          : 'text-muted-foreground'}"
      >
        {assistantMessages.characterCount(characterCount, longestMessage)}
      </p>
    {/if}
    {#if isAnswering}
      <Button variant="outline" size="sm" onclick={stop}>
        <SquareIcon aria-hidden="true" />{assistantMessages.stop}
      </Button>
    {:else}
      <Button type="submit" size="sm" disabled={!isSendable}>{assistantMessages.send}</Button>
    {/if}
  </div>
</form>
