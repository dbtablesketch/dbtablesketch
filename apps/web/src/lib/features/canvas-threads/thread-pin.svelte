<!--
  A pin on the canvas (DS-12.1): the initials or photo (AC-07.6) and color of the person who started the
  thread, or the number of open ones where several are at one spot. Its point is the pin's place, and it has one size on the
  screen at every zoom. Every state has a sign or a shape beside its color.
-->
<script lang="ts">
  import CheckIcon from "@lucide/svelte/icons/check";
  import LinkIcon from "@lucide/svelte/icons/link-2";

  import PersonPhoto from "#lib/components/person-photo.svelte";
  import { initials } from "#lib/features/presence/initials.ts";
  import { personColor } from "#lib/features/presence/person-colors.ts";

  import { pinHeight, pinWidth, type Place } from "./pin-places.ts";

  type Props = {
    /** The id of its thread, of the first one with several. */
    pinId: string;
    place: Place;
    zoom: number;
    label: string;
    /** Whose thread it is, null for several threads. */
    person: { name: string; colorNumber: number; photoAddress?: string | null } | null;
    /** How many of several threads are open. */
    openCount: number;
    isUnread: boolean;
    isResolved: boolean;
    /** Whether its bubble is open. */
    isOpen: boolean;
    /** Whether it is held over a table or a group that it would be connected to. */
    isConnecting?: boolean;
    /** Whether it follows the pointer. */
    isDragged?: boolean;
    /** Whether clicks go through it, to what is under it. */
    isPassedThrough?: boolean;
    onOpen: () => void;
    /** A press that can become a drag; without it the pin cannot be moved. */
    onPress?: ((press: PointerEvent) => void) | undefined;
    /** A right-click, or the key for the menu. */
    onMenu?: (() => void) | undefined;
  };

  let {
    pinId,
    place,
    zoom,
    label,
    person,
    openCount,
    isUnread,
    isResolved,
    isOpen,
    isConnecting = false,
    isDragged = false,
    isPassedThrough = false,
    onOpen,
    onPress,
    onMenu,
  }: Props = $props();

  const outline = "M14 33C10.5 28 1.5 22.5 1.5 14a12.5 12.5 0 1 1 25 0C26.5 22.5 17.5 28 14 33Z";
  const isFaded = $derived(isResolved);
  const fill = $derived.by(() => {
    if (person === null) {
      return "var(--card)";
    }
    const color = personColor(person.colorNumber);
    return isFaded ? `color-mix(in srgb, ${color} 22%, var(--card))` : color;
  });
  const textColor = $derived(
    person === null
      ? "var(--card-foreground)"
      : isFaded
        ? "var(--muted-foreground)"
        : `var(--person-${person.colorNumber}-text)`,
  );
  /** Over the edge of the pin, each at a corner of its own. */
  const sign =
    "absolute flex items-center justify-center rounded-full border border-card bg-foreground text-card";
</script>

<button
  type="button"
  data-thread-pin={pinId}
  data-canvas-control
  aria-label={label}
  title={label}
  aria-haspopup="dialog"
  aria-expanded={isOpen}
  class="nodrag nopan pointer-events-auto absolute block rounded-t-full font-sans select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none {isOpen ||
  isConnecting ||
  isDragged
    ? 'z-30'
    : 'z-20'}"
  inert={isPassedThrough}
  style="cursor: {isDragged ? 'grabbing' : 'pointer'} !important; touch-action: {onPress
    ? 'none'
    : 'auto'}; left: {place.x}px; top: {place.y}px; width: {pinWidth}px; height: {pinHeight}px; transform: scale({1 /
    zoom}) translate(-50%, -100%); transform-origin: top left;"
  onpointerdown={(event) => {
    event.stopPropagation();
    if (event.button === 0 && !event.ctrlKey) {
      onPress?.(event);
    }
  }}
  oncontextmenu={(event) => {
    if (onMenu) {
      event.preventDefault();
      event.stopPropagation();
      onMenu();
    }
  }}
  ondblclick={(event) => event.stopPropagation()}
  onclick={(event) => {
    event.stopPropagation();
    onOpen();
  }}
>
  <svg
    aria-hidden="true"
    width={pinWidth}
    height={pinHeight}
    viewBox="0 0 {pinWidth} {pinHeight}"
    class="absolute inset-0 overflow-visible drop-shadow-sm"
  >
    {#if person === null}
      <!-- Another one behind it. -->
      <path
        d={outline}
        transform="translate(4 -3)"
        fill="var(--card)"
        stroke="var(--muted-foreground)"
        stroke-width="1.5"
      />
    {/if}
    {#if isOpen}
      <path d={outline} fill="none" stroke="var(--blueprint)" stroke-width="7" data-open-ring />
    {/if}
    <path
      d={outline}
      {fill}
      stroke={person === null || isFaded ? "var(--muted-foreground)" : "var(--card)"}
      stroke-width="1.5"
    />
  </svg>
  <span
    class="absolute inset-x-0 top-0 flex h-7 items-center justify-center text-[11px] leading-none font-semibold tabular-nums"
    style="color: {textColor};"
    data-pin-text>{person === null ? openCount : initials(person.name)}</span
  >
  {#if person?.photoAddress}
    <!-- Inside the head, so the person's color stays around it. Resolved, it is gray and not see-through,
         since the initials are under it. -->
    <span
      aria-hidden="true"
      class="absolute top-1 left-1 size-5 overflow-hidden rounded-full {isFaded ? 'grayscale' : ''}"
      data-pin-photo
    >
      <PersonPhoto photoAddress={person.photoAddress} />
    </span>
  {/if}
  {#if isUnread}
    <span
      class="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border border-card bg-blueprint"
      data-unread-dot
    ></span>
  {/if}
  {#if isResolved}
    <span class="{sign} -right-1 bottom-1.5 size-3.5" data-resolved-sign>
      <CheckIcon aria-hidden="true" class="size-2.5" strokeWidth={3.5} />
    </span>
  {/if}
  {#if isConnecting}
    <span class="{sign} -top-1 -left-1.5 size-4" data-connecting-sign>
      <LinkIcon aria-hidden="true" class="size-3" strokeWidth={2.5} />
    </span>
  {/if}
</button>
