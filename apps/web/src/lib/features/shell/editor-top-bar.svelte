<script lang="ts">
  // The editor's top bar (11-ui-architecture.md, Editor layout): the logo, which goes back to the
  // diagram list with a tooltip saying so (PG-08.7), the menu bar, the diagram name and its save
  // state (a button that saves where the page gives `onSaveStatusClick`, PG-11.3), the linked file
  // between them where the page gives `linkedFile` (PG-09.8), the Canvas / Code / Split switch, AI,
  // panel toggles and the theme toggle.
  import PanelLeftIcon from "@lucide/svelte/icons/panel-left";
  import PanelRightIcon from "@lucide/svelte/icons/panel-right";

  import type { ComponentProps, Snippet } from "svelte";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";
  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import AppLogo from "#lib/components/app-logo.svelte";
  import CutText from "#lib/components/cut-text.svelte";
  import LinkedFileBadge from "#lib/features/diagrams/linked-file-badge.svelte";
  import type { DiagramSwitch } from "#lib/features/diagrams/diagram-switch.ts";
  import type { LinkedFile, SaveStatus } from "#lib/features/diagrams/save-places.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import AiMenu from "./ai-menu.svelte";
  import DocumentLockButton from "./document-lock-button.svelte";
  import MenuBar from "./menu-bar.svelte";
  import SaveStatusMark from "./save-status-mark.svelte";
  import ViewSwitch from "./view-switch.svelte";

  let {
    diagramName,
    savedState,
    saveStatusKind,
    linkedFile = null,
    saveStatusHint,
    saveStatusTip,
    saveProblem,
    onSaveStatusClick,
    documentLock,
    diagramSwitch,
    afterName,
    peopleHere,
    afterViewSwitch,
  }: {
    diagramName: string;
    savedState: string;
    /** What the status is about, for its icon on a narrower screen (PG-11.5). */
    saveStatusKind: SaveStatus["kind"];
    /** The file a linked diagram writes, shown between the name and the status (PG-09.8). */
    linkedFile?: LinkedFile | null;
    /**
     * Said after the save status, and as its tooltip, when the status asks for a click, for
     * example while a linked file waits for permission (PG-17.3).
     */
    saveStatusHint?: string;
    /**
     * The tooltip of a save status whose click does more than save, such as merging a file that
     * changed elsewhere (PG-19.7) or choosing where a new diagram is saved (PG-11.4). The status
     * then stands out.
     */
    saveStatusTip?: string;
    /**
     * Why the last save failed (SV-06.11, server mode): the status's tooltip, in the destructive
     * color, so "not saved" says why; a click saves again.
     */
    saveProblem?: string;
    /** When given, the save status is a button that saves (PG-11.3). */
    onSaveStatusClick?: () => void;
    /** When given, the lock and the read-only mark stand beside the save status (DM-12). */
    documentLock?: ComponentProps<typeof DocumentLockButton>;
    /** When given, the File menu has Switch diagram (NV-08.1). */
    diagramSwitch?: DiagramSwitch;
    /** Rendered after the diagram's name (the Public badge, DM-09.1). */
    afterName?: Snippet;
    /** Rendered before the Canvas / Code / Split switch: who else is here (RT-02.1). */
    peopleHere?: Snippet;
    /** Rendered beside the Canvas / Code / Split switch (the design preview's Present toggle). */
    afterViewSwitch?: Snippet;
  } = $props();
  const editor = useLayoutState();
  const place = useDiagramPlace();

  const saveStatusTitle = $derived(
    saveProblem ?? saveStatusTip ?? saveStatusHint ?? messages.saveStatus.clickToSave,
  );

  const iconButton =
    "rounded-md p-1 sm:p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none aria-pressed:text-blueprint";
</script>

<!-- The closer spacing and the icons in place of words below lg leave room for every mark at once, from
     360 pixels up: the people, the level, the save status, the lock and the read-only mark. -->
<header
  data-editor-region="top-bar"
  class="flex h-11 shrink-0 items-center gap-0.5 border-b bg-card px-1 sm:gap-1.5 sm:px-2 lg:gap-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
>
  <Tooltip.Provider>
    <Tooltip.Root>
      <Tooltip.Trigger>
        {#snippet child({ props })}
          <!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
          <a
            {...props}
            href={place.listPath}
            class="flex shrink-0 items-center rounded-md p-0.5 hover:bg-accent sm:p-1 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            aria-label={messages.backToDiagrams}
          >
            <AppLogo class="size-6" />
          </a>
          <!-- eslint-enable svelte/no-navigation-without-resolve -->
        {/snippet}
      </Tooltip.Trigger>
      <!-- Rendered in the header, not portaled to the body, so it stays inside a landmark. -->
      <Tooltip.Content side="bottom" sideOffset={4} portalProps={{ disabled: true }}>
        {messages.backToDiagrams}
      </Tooltip.Content>
    </Tooltip.Root>
  </Tooltip.Provider>

  <MenuBar {diagramSwitch} />

  <span aria-hidden="true" class="mx-1 hidden h-5 w-px bg-border lg:block"></span>

  <!-- Too narrow for all of it, the save status is cut first, then the name; badges and marks stay. -->
  <div class="flex min-w-0 items-baseline gap-0.5 sm:gap-1 lg:gap-2">
    <!-- A long name is cut with the full name in a tooltip (DM-08.4), kept in the header. -->
    <Tooltip.Provider>
      <CutText
        tag="h1"
        text={diagramName}
        side="bottom"
        isPortalled={false}
        class="truncate text-sm font-semibold"
        data-testid="editor-title"
      />
    </Tooltip.Provider>
    {@render afterName?.()}
    {#if linkedFile}
      <div class="hidden max-w-64 min-w-3.5 self-center md:flex">
        <LinkedFileBadge {linkedFile} />
      </div>
    {/if}
    {#if onSaveStatusClick}
      <button
        type="button"
        class={[
          "hidden min-w-0 shrink-[9999] truncate rounded px-1 font-mono text-xs hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none lg:inline",
          saveProblem
            ? "text-destructive"
            : saveStatusTip
              ? "font-medium text-foreground"
              : "text-muted-foreground",
        ]}
        title={saveStatusTitle}
        data-testid="saved-state"
        data-tour-stop="saving"
        onclick={onSaveStatusClick}
      >
        {savedState}{#if saveStatusHint}<span data-save-status-hint>{` · ${saveStatusHint}`}</span
          >{/if}
      </button>
    {:else}
      <span
        class="hidden min-w-0 shrink-[9999] truncate font-mono text-xs text-muted-foreground lg:inline"
        title={savedState}
        data-testid="saved-state"
        data-tour-stop="saving"
      >
        {savedState}
      </span>
    {/if}
    <SaveStatusMark
      kind={saveStatusKind}
      label={saveStatusHint ? `${savedState} · ${saveStatusHint}` : savedState}
      title={onSaveStatusClick ? saveStatusTitle : savedState}
      onclick={onSaveStatusClick}
    />
    {#if documentLock}
      <DocumentLockButton {...documentLock} />
    {/if}
  </div>

  <div class="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1 lg:gap-1.5">
    {@render peopleHere?.()}
    <ViewSwitch layout={editor} />
    <AiMenu />
    {@render afterViewSwitch?.()}
    <button
      type="button"
      class={iconButton}
      aria-label={messages.toggleLeftPanel}
      aria-pressed={editor.isLeftPanelOpen}
      onclick={() => editor.toggleLeftPanel()}
    >
      <PanelLeftIcon aria-hidden="true" class="size-4" />
    </button>
    <button
      type="button"
      class={iconButton}
      aria-label={messages.toggleRightPanel}
      aria-pressed={editor.isRightPanelOpen}
      onclick={() => editor.setRightPanelOpen(!editor.isRightPanelOpen)}
    >
      <PanelRightIcon aria-hidden="true" class="size-4" />
    </button>
    <span class="hidden sm:contents">
      <ThemeToggle label={messages.toggleTheme} />
    </span>
  </div>
</header>
