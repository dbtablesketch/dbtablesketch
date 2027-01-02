<!--
  The field for a message (DS-10.4): a new one, an answer or the new text of one. It writes into the
  draft it is given, which keeps the text until the server has it. Ctrl/Cmd+Enter sends, and Escape
  leaves the field while it is empty (DS-02.7). An `@` offers people to mention (DS-09.1), and while they
  show the arrow keys, Enter, Tab and Escape are theirs.
-->
<script lang="ts">
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

  import type { DiscussionParticipant } from "#lib/server-api/discussions-client.ts";

  import { MentionChoice } from "./mention-choice.svelte.ts";
  import MentionMenu from "./mention-menu.svelte";
  import type { MessageDraft } from "./message-drafts.svelte.ts";
  import CopyTextButton from "./copy-text-button.svelte";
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
    /** What can be done instead, in place of why the text was not stored (DS-05.5). */
    offer?: { sentence: string; label: string; onAccept: () => void } | null;
    /** The text on its way already stands among the messages, so the field is empty meanwhile. */
    isSentTextShownElsewhere?: boolean;
    /** The discussion was deleted: the text stays to be gone on with and copied, and is never sent. */
    isEnded?: boolean;
    onSend: () => void;
    onCancel?: () => void;
    /** Escape in the empty field. With text in it the key does nothing. */
    onLeaveEmpty: () => void;
  };

  let {
    draft,
    fieldId,
    label,
    sendLabel = discussionMessages.send,
    hint = null,
    offer = null,
    isSentTextShownElsewhere = false,
    isEnded = false,
    onSend,
    onCancel,
    onLeaveEmpty,
  }: Props = $props();

  let field = $state<HTMLTextAreaElement | null>(null);
  const isSending = $derived(draft.sending !== null);
  const shownText = $derived(isSending && isSentTextShownElsewhere ? "" : draft.text);
  const characterCount = $derived(shownCharacterCount(shownText === "" ? "" : draft.storedText));
  const isTooLong = $derived(characterCount !== null && characterCount > longestMessage);
  const isSendable = $derived(!isEnded && !isSending && canBeSent(draft.storedText));
  const descriptionIds = $derived(
    [hint === null ? null : `${fieldId}-hint`, characterCount === null ? null : `${fieldId}-count`]
      .filter((descriptionId) => descriptionId !== null)
      .join(" "),
  );

  function send() {
    if (isSendable) {
      // Send and Try again cannot keep the focus: one is disabled now, the other goes away.
      field?.focus();
      stopMentioning();
      onSend();
    }
  }

  function acceptOffer() {
    // The button goes away with the offer.
    field?.focus();
    offer?.onAccept();
  }

  /** Of this field alone, also when its draft is another one later. */
  const mentionChoice = $derived(new MentionChoice(draft.mentionable));
  const menuId = $derived(`${fieldId}-mentions`);

  /** Looks what is typed at the cursor. */
  function followCursor() {
    if (field !== null && !isEnded) {
      const { selectionStart, selectionEnd } = field;
      mentionChoice.follow(draft.field, selectionStart === selectionEnd ? selectionEnd : null);
    }
  }

  /** Closes the list until something is typed again. */
  const stopMentioning = () => mentionChoice.follow(draft.field, null);

  function takeTyped(text: string) {
    if (!isSending) {
      draft.edit(text, field?.selectionEnd ?? null);
      followCursor();
    }
  }

  /** Puts the name in place of what was typed after the `@`. */
  async function mention(person: DiscussionParticipant) {
    const { typed } = mentionChoice;
    if (field === null || typed === null || isSending) {
      return;
    }
    const { start, end } = typed;
    const textAfter = draft.text.slice(end);
    const inserted = `@${person.name}${/^\s/.test(textAfter) ? "" : " "}`;
    field.focus();
    field.setSelectionRange(start, end);
    // As if it was typed, so that the browser can undo it.
    if (!document.execCommand("insertText", false, inserted)) {
      const cursor = start + inserted.length;
      draft.edit(draft.text.slice(0, start) + inserted + textAfter, cursor);
      await tick();
      field.setSelectionRange(cursor, cursor);
    }
    draft.mention(start, person);
    followCursor();
  }

  /** Whether the key was meant for the list of people. */
  function handleKeyOfMenu({ key, shiftKey, ctrlKey, metaKey, altKey }: KeyboardEvent): boolean {
    const { activePerson } = mentionChoice;
    if (activePerson === null || shiftKey || ctrlKey || metaKey || altKey) {
      return false;
    }
    if (key === "ArrowDown" || key === "ArrowUp") {
      mentionChoice.move(key === "ArrowDown" ? 1 : -1);
    } else if (key === "Enter" || key === "Tab") {
      void mention(activePerson);
    } else if (key === "Escape") {
      mentionChoice.close();
    } else {
      return false;
    }
    return true;
  }

  function handleKey(event: KeyboardEvent) {
    // Both keys also end a word of an input method, which is not meant for the field.
    if (event.isComposing) {
      return;
    }
    if (handleKeyOfMenu(event)) {
      event.preventDefault();
      event.stopPropagation();
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      send();
    } else if (event.key === "Escape" && shownText.trim() === "") {
      event.preventDefault();
      event.stopPropagation();
      onLeaveEmpty();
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
    bind:this={field}
    id={fieldId}
    dir="auto"
    rows="3"
    readonly={isSending}
    aria-invalid={isTooLong}
    aria-describedby={descriptionIds === "" ? undefined : descriptionIds}
    class="field-sizing-content max-h-48 min-h-18 w-full resize-none rounded-md border bg-background px-2.5 py-2 text-sm wrap-anywhere focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-invalid:border-destructive"
    aria-autocomplete="list"
    aria-haspopup="listbox"
    aria-controls={mentionChoice.isOpen ? menuId : undefined}
    aria-activedescendant={mentionChoice.isOpen
      ? `${menuId}-${mentionChoice.activePosition}`
      : undefined}
    onkeydown={handleKey}
    onkeyup={(event) => {
      // The other keys type, or are the list's.
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
        followCursor();
      }
    }}
    onclick={followCursor}
    onblur={stopMentioning}
    bind:value={() => shownText, takeTyped}></textarea>
  {#if field !== null && mentionChoice.isOpen}
    <MentionMenu
      choice={mentionChoice}
      {menuId}
      {field}
      onChoose={(person) => void mention(person)}
    />
  {/if}
  <!-- On the page from the start, since only a change of it is read out. -->
  <p class="sr-only" role="status" data-mention-count>
    {mentionChoice.isOpen ? discussionMessages.mentions.offered(mentionChoice.offered.length) : ""}
  </p>
  {#if hint !== null}
    <p id="{fieldId}-hint" class="text-xs text-muted-foreground">{hint}</p>
  {/if}
  {#if offer !== null}
    <div role="alert" class="flex flex-col items-start gap-1.5 text-xs" data-discussion-offer>
      <p class="wrap-anywhere text-destructive">{offer.sentence}</p>
      <Button variant="outline" size="xs" disabled={!isSendable} onclick={acceptOffer}>
        {offer.label}
      </Button>
    </div>
  {:else if draft.problem !== null && !isEnded}
    <ProblemLine problem={draft.problem} onTryAgain={isSendable ? send : undefined} />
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
    {#if isEnded}
      <CopyTextButton text={draft.text} />
    {:else}
      <Button type="submit" size="sm" disabled={!isSendable}>
        {isSending ? discussionMessages.sending : sendLabel}
      </Button>
    {/if}
  </div>
</form>
