<script lang="ts">
  // The level of one entry in Manage access, or of whoever is added next: a button with a menu,
  // named for a screen reader as "Access for Ana, can edit" (TM-04.7).
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { AccessLevel } from "#lib/storage/server-storage.ts";

  type Props = {
    /** Whose level it is, for the button's name. */
    name: string;
    level: AccessLevel;
    levels: AccessLevel[];
    describedBy?: string;
    onChoose: (level: AccessLevel) => void;
  };

  let { name, level, levels, describedBy, onChoose }: Props = $props();

  const labels = peopleMessages.manageAccess;
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button
        variant="outline"
        size="sm"
        {...props}
        aria-label={labels.accessOf(name, labels.levels[level])}
        aria-describedby={describedBy}
      >
        {labels.levels[level]}<ChevronDownIcon aria-hidden="true" />
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content align="end" class="w-48" aria-label={labels.levelMenu}>
    <DropdownMenu.RadioGroup
      value={level}
      onValueChange={(value) => {
        const chosenLevel = levels.find((entry) => entry === value);
        if (chosenLevel !== undefined && chosenLevel !== level) {
          onChoose(chosenLevel);
        }
      }}
    >
      {#each levels as offeredLevel (offeredLevel)}
        <DropdownMenu.RadioItem value={offeredLevel} closeOnSelect>
          {labels.levels[offeredLevel]}
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
