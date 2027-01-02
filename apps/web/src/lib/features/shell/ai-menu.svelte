<script lang="ts">
  // The AI button of the top bar (AI-10.8), shared by the real editor and the design preview: a menu
  // with everything the app has for AI, each with a line on what it does. Its first item is the
  // assistant, where there is one and the person may ask it (AI-01.7), and then its quick actions
  // (AI-02), or Use your own AI key where only that would bring one (AI-13.6). On a phone there is no room for
  // the button: there Take to your AI is in the Edit menu and the assistant in the View menu.
  import SparklesIcon from "@lucide/svelte/icons/sparkles";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { resolve } from "$app/paths";

  import {
    useCommandRegistry,
    type CommandId,
    type EditorCommand,
  } from "#lib/commands/command-registry.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { aiMenuMessages as labels } from "#lib/i18n/ai-menu-messages.ts";

  const commands = useCommandRegistry();
  const assistantCommandIds: readonly CommandId[] = [
    "assistant.ask",
    "assistant.generateSchema",
    "assistant.reviewSchema",
    "assistant.explainSchema",
    "assistant.addTables",
    "assistant.useOwnKey",
  ];
  const assistantCommands = $derived(
    assistantCommandIds
      .map((commandId) => commands.find(commandId))
      .filter((command) => command !== undefined),
  );
  const takeToAi = $derived(commands.find("edit.takeToAi"));

  /** What was chosen of the assistant: it opens once the menu is gone, and then has the focus. */
  let chosenCommand: EditorCommand | null = null;

  function openChosenAssistant(event: Event) {
    if (chosenCommand !== null) {
      const { run } = chosenCommand;
      chosenCommand = null;
      event.preventDefault();
      run?.();
    }
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="hidden items-center gap-1.5 rounded-md border border-blueprint/40 bg-blueprint-soft px-2.5 py-1 text-xs font-medium text-blueprint hover:border-blueprint focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none data-[state=open]:border-blueprint sm:flex lg:mr-1"
    title={labels.hint}
  >
    <SparklesIcon aria-hidden="true" class="size-3.5" />{labels.button}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content class="w-80" align="end" onCloseAutoFocus={openChosenAssistant}>
    {#each assistantCommands as command (command.id)}
      {#if command.isAvailable?.() ?? true}
        <DropdownMenu.Item class="items-start" onSelect={() => (chosenCommand = command)}>
          <span class="grid gap-0.5">
            <span class="font-medium">{command.label}</span>
            <span class="text-xs text-muted-foreground">{command.description}</span>
          </span>
        </DropdownMenu.Item>
      {:else}
        <!-- Not `disabled`, which the arrow keys pass over: the reason is for everybody. -->
        <DropdownMenu.Item class="items-start" onSelect={(event) => event.preventDefault()}>
          {#snippet child({ props })}
            <div {...props} aria-disabled="true">
              <span class="grid gap-0.5">
                <span class="font-medium opacity-60">{command.label}</span>
                <span class="text-xs text-muted-foreground">{command.unavailableReason?.()}</span>
              </span>
            </div>
          {/snippet}
        </DropdownMenu.Item>
      {/if}
    {/each}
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
