<script lang="ts">
  // The accounts of /settings/users (SV-10.6). The window scrolls and only the rows of
  // window-with-kept-row.ts are in the page, each at its own place, so the list has its whole height and the
  // next accounts are asked for as its end comes near.
  import { onDestroy, untrack } from "svelte";

  import { rowOffsets } from "#lib/features/shell/virtual-window.ts";
  import { windowWithKeptRow } from "#lib/features/shell/window-with-kept-row.ts";
  import { usersMessages as labels } from "#lib/i18n/users-messages.ts";
  import type { ListedUser } from "#lib/server-api/users-client.ts";

  import UserRow from "./user-row.svelte";
  import type { UsersState } from "./users-state.svelte.ts";

  type Props = {
    usersState: UsersState;
    users: ListedUser[];
    hasMore: boolean;
    onDelete: (user: ListedUser) => void;
  };

  let { usersState, users, hasMore, onDelete }: Props = $props();

  /** The height of an account with one line each for the name and the email, until one is measured. */
  const estimatedRowHeight = 61;

  let listElement = $state<HTMLUListElement | null>(null);
  let viewTop = $state(0);
  let viewHeight = $state(0);
  let keptUserId = $state<string | null>(null);

  /** The measured heights by the account's id; `heightsVersion` says when they changed. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const measuredHeights = new Map<string, number>();
  let heightsVersion = $state(0);
  let measuredWidth = 0;

  const offsets = $derived.by(() => {
    void heightsVersion;
    const known = [...measuredHeights.values()];
    const typicalHeight =
      known.length > 0
        ? known.reduce((total, height) => total + height, 0) / known.length
        : estimatedRowHeight;
    return rowOffsets(users, (user) => measuredHeights.get(user.id) ?? typicalHeight);
  });
  const listWindow = $derived(
    windowWithKeptRow({
      offsets,
      viewTop,
      viewHeight,
      keptPosition: keptUserId === null ? -1 : users.findIndex((user) => user.id === keptUserId),
    }),
  );

  /** Reads the part of the list in view. */
  function followWindow() {
    if (listElement) {
      const { top } = listElement.getBoundingClientRect();
      viewTop = Math.max(0, -top);
      viewHeight = Math.max(0, window.innerHeight - Math.max(0, top));
    }
  }

  const sizeObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          let hasChanged = false;
          for (const { target } of entries) {
            const { width, height } = target.getBoundingClientRect();
            const { userId } = (target as HTMLElement).dataset;
            if (userId === undefined) {
              // Another width wraps the rows that are not drawn in another way too.
              if (width !== measuredWidth) {
                measuredWidth = width;
                measuredHeights.clear();
                measureDrawnRows();
                hasChanged = true;
              }
            } else if (height > 0 && measuredHeights.get(userId) !== height) {
              measuredHeights.set(userId, height);
              hasChanged = true;
            }
          }
          if (hasChanged) {
            heightsVersion += 1;
          }
          followWindow();
        });
  onDestroy(() => sizeObserver?.disconnect());

  function measureDrawnRows() {
    for (const row of listElement?.children ?? []) {
      const { userId } = (row as HTMLElement).dataset;
      const { height } = row.getBoundingClientRect();
      if (userId !== undefined && height > 0) {
        measuredHeights.set(userId, height);
      }
    }
  }

  function observed(element: HTMLElement) {
    sizeObserver?.observe(element);
    return () => sizeObserver?.unobserve(element);
  }

  $effect(() => {
    if (listElement) {
      untrack(followWindow);
    }
  });

  // Asked again after each page, since a tall window can show more than one at once.
  $effect(() => {
    if (hasMore && listWindow.isNearEnd && !usersState.isReading && !usersState.isReadingMore) {
      untrack(() => void usersState.showMore());
    }
  });

  /** Remembers the account the keyboard is at, whose row then stays when it is scrolled away. */
  function keepFocusedRow(event: FocusEvent) {
    const row = event.target instanceof Element ? event.target.closest("[data-user-id]") : null;
    keptUserId = row instanceof HTMLElement ? (row.dataset.userId ?? null) : null;
  }

  /**
   * Brings a button the keyboard went to into view at once. Safari does it a moment later, and not at all
   * while the page still scrolls, as it does after End.
   */
  function revealFocusedButton(event: FocusEvent) {
    if (event.target instanceof HTMLElement && event.target.matches(":focus-visible")) {
      event.target.scrollIntoView({ block: "nearest" });
    }
  }
</script>

<ul
  bind:this={listElement}
  class={[
    "relative mt-4 rounded-md border transition-opacity [overflow-anchor:none]",
    usersState.isReading && "opacity-60",
  ]}
  style:height="{offsets[users.length]! + 2}px"
  aria-label={labels.list}
  aria-busy={usersState.isReading}
  onfocusin={(event) => {
    keepFocusedRow(event);
    revealFocusedButton(event);
  }}
  {@attach observed}
>
  {#each listWindow.positions as position (users[position]!.id)}
    {@const user = users[position]!}
    <li
      class={["absolute inset-x-0", position > 0 && "border-t"]}
      style:top="{offsets[position]}px"
      data-user-id={user.id}
      aria-posinset={position + 1}
      aria-setsize={hasMore ? -1 : users.length}
      {@attach observed}
    >
      <UserRow {usersState} {user} onDelete={() => onDelete(user)} />
    </li>
  {/each}
</ul>

<svelte:window onscroll={followWindow} onresize={followWindow} />
