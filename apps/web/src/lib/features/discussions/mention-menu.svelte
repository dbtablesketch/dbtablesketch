<!--
  The people offered at a message field after an `@` (DS-09.1), over or under the field, wherever there is
  more room. The focus stays in the field, whose keys move through the list.
-->
<script lang="ts">
  import { on } from "svelte/events";

  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { DiscussionParticipant } from "#lib/server-api/discussions-client.ts";

  import type { MentionChoice } from "./mention-choice.svelte.ts";

  type Props = {
    choice: MentionChoice;
    menuId: string;
    field: HTMLElement;
    onChoose: (person: DiscussionParticipant) => void;
  };

  let { choice, menuId, field, onChoose }: Props = $props();

  const gapToField = 4;

  /** In front of everything, since the panel's scrolled lists would cut it off. */
  function showAtField(menu: HTMLElement) {
    const place = () => {
      const fieldBox = field.getBoundingClientRect();
      const roomBelow = window.innerHeight - fieldBox.bottom;
      const isAbove = fieldBox.top > roomBelow;
      menu.style.left = `${fieldBox.left}px`;
      menu.style.width = `${fieldBox.width}px`;
      menu.style.top = isAbove ? "auto" : `${fieldBox.bottom + gapToField}px`;
      menu.style.bottom = isAbove ? `${window.innerHeight - fieldBox.top + gapToField}px` : "auto";
    };
    menu.showPopover();
    place();
    // The field grows with its text.
    const observer = new ResizeObserver(place);
    observer.observe(field);
    const stopListening = [
      on(window, "resize", place),
      on(document, "scroll", place, { capture: true, passive: true }),
    ];
    return () => {
      observer.disconnect();
      stopListening.forEach((stop) => stop());
    };
  }

  const scrollToActive = (position: number) => (option: HTMLElement) => {
    if (position === choice.activePosition) {
      option.scrollIntoView({ block: "nearest" });
    }
  };
</script>

<ul
  id={menuId}
  popover="manual"
  role="listbox"
  aria-label={discussionMessages.mentions.people}
  class="fixed inset-auto m-0 max-h-48 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
  data-mention-menu
  onmousedown={(event) => event.preventDefault()}
  {@attach showAtField}
>
  {#each choice.offered as person, position (person.id)}
    <!-- The keys are the field's, which keeps the focus. -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <li
      id="{menuId}-{position}"
      role="option"
      aria-selected={position === choice.activePosition}
      dir="auto"
      class="cursor-pointer rounded-sm px-2 py-1.5 text-sm wrap-anywhere aria-selected:bg-accent aria-selected:text-accent-foreground"
      onpointermove={() => choice.moveTo(position)}
      onclick={() => onChoose(person)}
      {@attach scrollToActive(position)}
    >
      {person.name}
    </li>
  {/each}
</ul>
