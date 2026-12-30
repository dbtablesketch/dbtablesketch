<script lang="ts">
  // The avatars of who else has the diagram open, in the top bar (RT-02.1): up to 5, then "+n" with
  // the rest in a menu, and on a narrow screen one button with everybody in its menu. With
  // `onShowPerson` a click or Enter shows once what that person looks at; who has no canvas in front of them has the
  // reason in the tooltip and the menu instead. With `onFollow` a click follows the person and a second
  // one stops (RT-08.1), and beside the avatars stands how many follow this person (RT-08.5).
  import EyeIcon from "@lucide/svelte/icons/eye";
  import UsersIcon from "@lucide/svelte/icons/users";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";
  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import PersonAvatar from "#lib/components/person-avatar.svelte";

  import { personColor } from "./person-colors.ts";
  import { presenceMessages } from "./presence-messages.ts";
  import type { PresentPerson } from "./present-people-list.ts";

  type Props = {
    people: readonly PresentPerson[];
    onShowPerson?: (person: PresentPerson) => void;
    /** Why there is nothing to show of the person; null when there is. */
    whyNotShown?: (person: PresentPerson) => string | null;
    /** Follows the person, in place of showing once what they look at. */
    onFollow?: (person: PresentPerson) => void;
    onStopFollowing?: () => void;
    followedUserId?: string | null;
    /** Why the person cannot be followed; null when they can. */
    whyNotFollowed?: (person: PresentPerson) => string | null;
    /** Who follows this person. */
    followers?: readonly PresentPerson[];
  };

  let {
    people,
    onShowPerson,
    whyNotShown = () => null,
    onFollow,
    onStopFollowing,
    followedUserId = null,
    whyNotFollowed = () => null,
    followers = [],
  }: Props = $props();

  const avatarCount = 5;
  const peopleWithAvatar = $derived(people.slice(0, avatarCount));
  const otherPeople = $derived(people.slice(avatarCount));

  /** From which width on there is room for the avatars beside the diagram's name. */
  const isFewPeople = $derived(people.length <= 3);

  const focusOutline =
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  const menuButton = `flex h-6 shrink-0 items-center gap-1 rounded-full border bg-muted px-1.5 text-xs font-medium whitespace-nowrap text-foreground hover:bg-accent ${focusOutline}`;

  /** Why a click does nothing. Somebody away from the canvas is followed all the same (RT-08.4). */
  function whyNotChosen(person: PresentPerson): string | null {
    if (onFollow === undefined) {
      return whyNotShown(person);
    }
    return isFollowed(person) ? null : whyNotFollowed(person);
  }

  function isFollowed({ userId }: PresentPerson): boolean {
    return userId === followedUserId;
  }

  function choose(person: PresentPerson) {
    if (onFollow === undefined) {
      onShowPerson?.(person);
    } else if (isFollowed(person)) {
      onStopFollowing?.();
    } else {
      onFollow(person);
    }
  }

  /** What the tooltip and the menu say of the person besides the level. */
  function remarksOn(person: PresentPerson): string[] {
    return [whyNotChosen(person), onFollow === undefined ? null : whyNotShown(person)].filter(
      (remark) => remark !== null,
    );
  }

  /** The followed one has a ring in their color, close enough for the avatar beside it. */
  function followedRing(person: PresentPerson): string | undefined {
    return isFollowed(person)
      ? `box-shadow: 0 0 0 1px var(--card), 0 0 0 3px ${personColor(person.colorNumber)};`
      : undefined;
  }

  function accessibleName({ name, access }: PresentPerson): string {
    return access === "view" || access === "comment"
      ? presenceMessages.isViewing(name)
      : presenceMessages.isEditing(name);
  }

  /** The level when it is view or comment, and Guest for a guest; empty for who may edit. */
  function detailsOf({ access, isGuest }: PresentPerson): string {
    const level =
      access === "view" || access === "comment" ? [presenceMessages.levels[access]] : [];
    return [...level, ...(isGuest ? [presenceMessages.guest] : [])].join(" · ");
  }
</script>

{#snippet avatar({ name, initials, colorNumber, photoAddress }: PresentPerson)}
  <PersonAvatar {name} {initials} {colorNumber} photoAddress={photoAddress ?? null} size="small" />
{/snippet}

{#snippet peopleMenu(listedPeople: readonly PresentPerson[])}
  <DropdownMenu.Content align="end" class="w-60" aria-label={presenceMessages.peopleHere}>
    {#each listedPeople as person (person.userId)}
      {@const reason = whyNotChosen(person)}
      {@const remarks = [
        ...(isFollowed(person) ? [presenceMessages.isFollowed] : []),
        ...remarksOn(person),
      ]}
      <!-- Named by its content, not a label, which would have to hold the initials it shows. The name
           comes first, for typing its first letters. -->
      <DropdownMenu.Item disabled={reason !== null} onSelect={() => choose(person)}>
        <span class="sr-only"
          >{[accessibleName(person), detailsOf(person), ...remarks]
            .filter(Boolean)
            .join(", ")}</span
        >
        <span aria-hidden="true" class="flex shrink-0 rounded-full" style={followedRing(person)}
          >{@render avatar(person)}</span
        >
        <span aria-hidden="true" class="flex min-w-0 flex-1 flex-col">
          <span class="truncate">{person.name}</span>
          {#each remarks as remark (remark)}
            <span class="text-xs">{remark}</span>
          {/each}
        </span>
        <span aria-hidden="true" class="shrink-0 text-xs text-muted-foreground"
          >{detailsOf(person)}</span
        >
      </DropdownMenu.Item>
    {/each}
  </DropdownMenu.Content>
{/snippet}

{#if people.length > 0}
  <div role="group" aria-label={presenceMessages.peopleHere} class="flex shrink-0 items-center">
    <div
      class="hidden items-center gap-1 {isFewPeople ? 'xl:flex' : 'min-[1440px]:flex'}"
      data-people-avatars
    >
      <Tooltip.Provider>
        {#each peopleWithAvatar as person (person.userId)}
          {@const reason = whyNotChosen(person)}
          <Tooltip.Root>
            <!-- Not `disabled`: it is still reached by Tab and says who it is and why. -->
            <Tooltip.Trigger
              class="relative flex shrink-0 rounded-full {focusOutline} aria-disabled:cursor-default"
              aria-disabled={reason !== null}
              aria-pressed={onFollow === undefined ? undefined : isFollowed(person)}
              style={followedRing(person)}
              data-person-avatar={person.userId}
              onclick={() => {
                if (reason === null) {
                  choose(person);
                }
              }}
            >
              <span aria-hidden="true" data-person-initials>{@render avatar(person)}</span>
              <span class="sr-only">{accessibleName(person)}</span>
            </Tooltip.Trigger>
            <!-- In the header, not at the end of the page, so it stays inside a landmark. -->
            <Tooltip.Content side="bottom" sideOffset={4} portalProps={{ disabled: true }}>
              <span class="flex flex-col">
                <span class="font-medium break-words">{person.name}</span>
                {#if detailsOf(person) !== ""}
                  <span>{detailsOf(person)}</span>
                {/if}
                {#each remarksOn(person) as remark (remark)}
                  <span>{remark}</span>
                {/each}
                {#if onFollow !== undefined && reason === null}
                  <span
                    >{isFollowed(person)
                      ? presenceMessages.clickToStop
                      : presenceMessages.clickToFollow}</span
                  >
                {/if}
              </span>
            </Tooltip.Content>
          </Tooltip.Root>
        {/each}
      </Tooltip.Provider>
      {#if otherPeople.length > 0}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger
            class={menuButton}
            aria-label={presenceMessages.moreLabel(otherPeople.length)}
          >
            {presenceMessages.more(otherPeople.length)}
          </DropdownMenu.Trigger>
          {@render peopleMenu(otherPeople)}
        </DropdownMenu.Root>
      {/if}
    </div>
    <div class="flex {isFewPeople ? 'xl:hidden' : 'min-[1440px]:hidden'}">
      <DropdownMenu.Root>
        <!-- On a phone only the number has room; its name says the rest. -->
        <DropdownMenu.Trigger
          class="{menuButton} max-sm:min-w-6 max-sm:justify-center"
          aria-label={presenceMessages.countHere(people.length)}
        >
          <UsersIcon aria-hidden="true" class="size-3.5 max-sm:hidden" />
          <span class="sm:hidden">{people.length}</span>
          <span class="max-sm:hidden">{presenceMessages.countHere(people.length)}</span>
        </DropdownMenu.Trigger>
        {@render peopleMenu(people)}
      </DropdownMenu.Root>
    </div>
    {#if followers.length > 0}
      <!-- On a phone there is no room for it: the menu says of each person that they follow. -->
      <div class="ml-1 flex max-sm:hidden">
        <Tooltip.Provider>
          <Tooltip.Root>
            <!-- A button, so that Tab reaches it and its names. -->
            <Tooltip.Trigger
              class="flex h-6 shrink-0 cursor-default items-center gap-1 rounded-full border bg-muted px-1.5 text-xs font-medium text-foreground {focusOutline}"
              aria-label={presenceMessages.followersLabel(followers.map(({ name }) => name))}
              data-followers
            >
              <EyeIcon aria-hidden="true" class="size-3.5" />
              {followers.length}
            </Tooltip.Trigger>
            <Tooltip.Content side="bottom" sideOffset={4} portalProps={{ disabled: true }}>
              <span class="flex flex-col">
                <span class="font-medium">{presenceMessages.followerCount(followers.length)}</span>
                {#each followers as follower (follower.userId)}
                  <span class="break-words">{follower.name}</span>
                {/each}
              </span>
            </Tooltip.Content>
          </Tooltip.Root>
        </Tooltip.Provider>
      </div>
    {/if}
  </div>
{/if}
