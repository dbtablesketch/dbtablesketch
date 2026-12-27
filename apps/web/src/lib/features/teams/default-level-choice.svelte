<script lang="ts">
  // A group's default level (TM-05.4): a button with a menu of the four levels and none.
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  import { defaultLevelName, defaultLevels } from "./default-levels.ts";

  type Props = {
    id: string;
    level: AccessLevel | null;
    /** The button's name for a screen reader, which has the level in it. */
    label: string;
    onChoose: (level: AccessLevel | null) => void;
  };

  let { id, level, label, onChoose }: Props = $props();

  /** The menu's values are texts, so none has one too. */
  const valueOf = (offeredLevel: AccessLevel | null) => offeredLevel ?? "none";
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button variant="outline" size="sm" {...props} {id} aria-label={label}>
        {defaultLevelName(level)}<ChevronDownIcon aria-hidden="true" />
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content
    align="start"
    class="w-48"
    aria-label={peopleMessages.teamGroups.defaultLevel}
  >
    <DropdownMenu.RadioGroup
      value={valueOf(level)}
      onValueChange={(value) => {
        const chosenLevel = defaultLevels.find((entry) => valueOf(entry) === value);
        if (chosenLevel !== undefined && chosenLevel !== level) {
          onChoose(chosenLevel);
        }
      }}
    >
      {#each defaultLevels as offeredLevel (valueOf(offeredLevel))}
        <DropdownMenu.RadioItem value={valueOf(offeredLevel)} closeOnSelect>
          {defaultLevelName(offeredLevel)}
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
