<script lang="ts">
  // The avatars of who else has the diagram open, in the top bar (RT-02.1): up to 5, then "+n" with
  // the rest in a menu, and on a narrow screen one button with everybody in its menu. A click or
  // Enter shows what that person looks at (RT-02.5).
  import UsersIcon from "@lucide/svelte/icons/users";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";
  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import { personSurfaceStyle } from "./person-colors.ts";
  import { presenceMessages } from "./presence-messages.ts";
  import type { PresentPerson } from "./present-people-list.ts";

  type Props = {
    people: readonly PresentPerson[];
    onShowPerson: (person: PresentPerson) => void;
  };

  let { people, onShowPerson }: Props = $props();

  const avatarCount = 5;
  const peopleWithAvatar = $derived(people.slice(0, avatarCount));
  const otherPeople = $derived(people.slice(avatarCount));

  /** From which width on there is room for the avatars beside the diagram's name. */
  const isFewPeople = $derived(people.length <= 3);

  const avatarShape =
    "flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] leading-none font-semibold";
  const focusOutline =
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  const menuButton = `flex h-6 shrink-0 items-center gap-1 rounded-full border bg-muted px-1.5 text-xs font-medium whitespace-nowrap text-foreground hover:bg-accent ${focusOutline}`;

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

{#snippet peopleMenu(listedPeople: readonly PresentPerson[])}
  <DropdownMenu.Content align="end" class="w-60" aria-label={presenceMessages.peopleHere}>
    {#each listedPeople as person (person.userId)}
      <!-- Named by its content, not a label, which would have to hold the initials it shows. The name
           comes first, for typing its first letters. -->
      <DropdownMenu.Item onSelect={() => onShowPerson(person)}>
        <span class="sr-only"
          >{[accessibleName(person), detailsOf(person)].filter(Boolean).join(", ")}</span
        >
        <span aria-hidden="true" class={avatarShape} style={personSurfaceStyle(person.colorNumber)}
          >{person.initials}</span
        >
        <span aria-hidden="true" class="min-w-0 flex-1 truncate">{person.name}</span>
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
          <Tooltip.Root>
            <Tooltip.Trigger
              class="relative {avatarShape} {focusOutline}"
              style={personSurfaceStyle(person.colorNumber)}
              data-person-avatar={person.userId}
              onclick={() => onShowPerson(person)}
            >
              <span aria-hidden="true" data-person-initials>{person.initials}</span>
              <span class="sr-only">{accessibleName(person)}</span>
            </Tooltip.Trigger>
            <!-- In the header, not at the end of the page, so it stays inside a landmark. -->
            <Tooltip.Content side="bottom" sideOffset={4} portalProps={{ disabled: true }}>
              <span class="flex flex-col">
                <span class="font-medium break-words">{person.name}</span>
                {#if detailsOf(person) !== ""}
                  <span>{detailsOf(person)}</span>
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
  </div>
{/if}
