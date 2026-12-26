<script lang="ts">
  // The place the dashboard shows and the way to another one (DM-06.1): Personal, each of the
  // person's teams, Shared with me when something is, and New team. The app and the design preview
  // both show it.
  import ChevronsUpDownIcon from "@lucide/svelte/icons/chevrons-up-down";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import UserIcon from "@lucide/svelte/icons/user";
  import UsersIcon from "@lucide/svelte/icons/users";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import {
    personalPlace,
    placeKey,
    placeOfTeam,
    sharedPlace,
    type AccountPlace,
  } from "#lib/storage/account-place.ts";

  type Props = {
    place: AccountPlace;
    teams: readonly { id: string; name: string }[];
    /** Whether somebody shared a diagram with the person. */
    hasShared: boolean;
    onChoose: (place: AccountPlace) => void;
    onNewTeam: () => void;
    /** Called when the menu opens. */
    onOpen?: () => void;
  };

  let { place, teams, hasShared, onChoose, onNewTeam, onOpen }: Props = $props();
  const labels = messages.accountPlaces;

  const choices = $derived([
    { place: personalPlace, name: labels.personal },
    ...teams.map((team) => ({ place: placeOfTeam(team.id), name: team.name })),
    ...(hasShared ? [{ place: sharedPlace, name: labels.shared }] : []),
  ]);
  const shownKey = $derived(placeKey(place));
  // A team's name is known once the teams are read.
  const shownName = $derived(
    choices.find((choice) => placeKey(choice.place) === shownKey)?.name ??
      (place.kind === "shared" ? labels.shared : labels.team),
  );

  function choose(key: string) {
    const chosen = choices.find((choice) => placeKey(choice.place) === key);
    if (chosen && key !== shownKey) {
      onChoose(chosen.place);
    }
  }
</script>

<DropdownMenu.Root
  onOpenChange={(isOpen) => {
    if (isOpen) {
      onOpen?.();
    }
  }}
>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="outline" class="max-w-full" data-place-switcher>
        {#if place.kind === "personal"}
          <UserIcon aria-hidden="true" />
        {:else}
          <UsersIcon aria-hidden="true" />
        {/if}
        <span class="sr-only">{labels.place}</span>
        <span class="min-w-0 truncate">{shownName}</span>
        <ChevronsUpDownIcon aria-hidden="true" class="text-muted-foreground" />
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content class="w-64" align="start" aria-label={labels.choosePlace}>
    <DropdownMenu.RadioGroup value={shownKey} onValueChange={choose}>
      {#each choices as choice (placeKey(choice.place))}
        <DropdownMenu.RadioItem value={placeKey(choice.place)} closeOnSelect>
          <span class="min-w-0 break-words">{choice.name}</span>
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
    <DropdownMenu.Separator />
    <DropdownMenu.Item onSelect={onNewTeam}>
      <PlusIcon aria-hidden="true" />{messages.teamSettings.newTeam}
    </DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
