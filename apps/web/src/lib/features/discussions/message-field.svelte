<!--
  The field for a message (DS-10.4): a new one, an answer or the new text of one. It writes into the
  draft it is given, which keeps the text until the server has it. Ctrl/Cmd+Enter sends.
-->
<script lang="ts">
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

  import type { MessageDraft } from "./message-drafts.svelte.ts";
  import { canBeSent, longestMessage, shownCharacterCount } from "./message-length.ts";
  import ProblemLine from "./problem-line.svelte";

  type Props = {
    draft: MessageDraft;
    /** The field's id on the page. */
    fieldId: string;
    label: string;
    sendLabel?: string;
    /** Something to know before it is sent. */
    hint?: string | null;
    /** The text on its way already stands among the messages, so the field is empty meanwhile. */
    isSentTextShownElsewhere?: boolean;
    onSend: () => void;
    onCancel?: () => void;
  };

  let {
    draft,
    fieldId,
    label,
    sendLabel = discussionMessages.send,
    hint = null,
    isSentTextShownElsewhere = false,
    onSend,
    onCancel,
  }: Props = $props();

  const isSending = $derived(draft.sending !== null);
  const shownText = $derived(isSending && isSentTextShownElsewhere ? "" : draft.text);
  const characterCount = $derived(shownCharacterCount(shownText));
  const isTooLong = $derived(characterCount !== null && characterCount > longestMessage);
  const isSendable = $derived(!isSending && canBeSent(draft.text));
  const descriptionIds = $derived(
    [hint === null ? null : `${fieldId}-hint`, characterCount === null ? null : `${fieldId}-count`]
      .filter((descriptionId) => descriptionId !== null)
      .join(" "),
  );

  function send() {
    if (isSendable) {
      onSend();
    }
  }

  function sendWithKeyboard(event: KeyboardEvent) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.isComposing) {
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
  <label for={fieldId} class="text-xs font-medium text-muted-foreground">{label}</label>
  <textarea
    id={fieldId}
    dir="auto"
    rows="3"
    readonly={isSending}
    aria-invalid={isTooLong}
    aria-describedby={descriptionIds === "" ? undefined : descriptionIds}
    class="field-sizing-content max-h-48 min-h-18 w-full resize-none rounded-md border bg-background px-2.5 py-2 text-sm wrap-anywhere focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-invalid:border-destructive"
    onkeydown={sendWithKeyboard}
    bind:value={
      () => shownText,
      (text) => {
        if (!isSending) {
          draft.text = text;
        }
      }
    }></textarea>
  {#if hint !== null}
    <p id="{fieldId}-hint" class="text-xs text-muted-foreground">{hint}</p>
  {/if}
  {#if draft.problem !== null}
    <ProblemLine problem={draft.problem} onTryAgain={isSendable ? onSend : undefined} />
  {/if}
  <div class="flex items-center justify-end gap-1.5">
    {#if characterCount !== null}
      <p
        id="{fieldId}-count"
        class="mr-auto text-xs tabular-nums {isTooLong
          ? 'text-destructive'
          : 'text-muted-foreground'}"
      >
        {discussionMessages.characterCount(characterCount, longestMessage)}
      </p>
    {/if}
    {#if onCancel}
      <Button variant="ghost" size="sm" disabled={isSending} onclick={onCancel}>
        {discussionMessages.cancel}
      </Button>
    {/if}
    <Button type="submit" size="sm" disabled={!isSendable}>
      {isSending ? discussionMessages.sending : sendLabel}
    </Button>
  </div>
</form>
