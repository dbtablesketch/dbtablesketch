<script lang="ts">
  // The AI button of the top bar (AI-10.8), shared by the real editor and the design preview: a menu
  // with everything the app has for AI, each with a line on what it does. The assistant of a server
  // becomes its first item (AI-01.7). On a phone there is no room for it: there Take to your AI is
  // in the Edit menu.
  import SparklesIcon from "@lucide/svelte/icons/sparkles";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { resolve } from "$app/paths";

  import { useCommandRegistry } from "#lib/commands/command-registry.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { aiMenuMessages as labels } from "#lib/i18n/ai-menu-messages.ts";

  const commands = useCommandRegistry();
  const takeToAi = $derived(commands.find("edit.takeToAi"));
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="mr-1 hidden items-center gap-1.5 rounded-md border border-blueprint/40 bg-blueprint-soft px-2.5 py-1 text-xs font-medium text-blueprint hover:border-blueprint focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none data-[state=open]:border-blueprint sm:flex"
    title={labels.hint}
  >
    <SparklesIcon aria-hidden="true" class="size-3.5" />{labels.button}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content class="w-80" align="end">
    {#if takeToAi}
      <DropdownMenu.Item
        class="items-start"
        disabled={!(takeToAi.isAvailable?.() ?? true)}
        onSelect={takeToAi.run}
      >
        <span class="grid gap-0.5">
          <span class="font-medium">{takeToAi.label}</span>
          <span class="text-xs text-muted-foreground">{labels.takeToAiLine}</span>
        </span>
        {#if takeToAi.shortcut}
          <DropdownMenu.Shortcut class="font-mono tracking-normal">
            {formatShortcut(takeToAi.shortcut)}
          </DropdownMenu.Shortcut>
        {/if}
      </DropdownMenu.Item>
    {/if}
    <DropdownMenu.Item class="items-start">
      {#snippet child({ props })}
        <!-- A tab of its own, so the diagram stays open. -->
        <a {...props} href={resolve("/tools/ai-prompts")} target="_blank" rel="noopener">
          <span class="grid gap-0.5">
            <span class="font-medium">{labels.promptsTitle}</span>
            <span class="text-xs text-muted-foreground">{labels.promptsLine}</span>
          </span>
        </a>
      {/snippet}
    </DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
