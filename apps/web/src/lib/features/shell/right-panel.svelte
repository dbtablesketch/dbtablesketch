<script lang="ts" module>
  import type { RightPanelTab } from "#lib/state/layout-state.svelte.ts";

  export type RightPanelTabContent = {
    id: RightPanelTab;
    label: string;
    /** A number beside the label. */
    count?: number;
    /** What the number counts, for a screen reader, where the label does not say it. */
    countNote?: string;
    content: Snippet;
    /** Whether the content stays on the page, hidden, while another tab is open. */
    isKeptWhileHidden?: boolean;
  };
</script>

<script lang="ts">
  // The right panel (NV-04): Issues, History and, where the editor gives them, Discussions, Threads, Proposals
  // and AI, one shown at a time, opened and closed from the top bar. Its open state and tab are remembered by
  // LayoutState; a remembered tab that is not given here shows the first one.
  import GitPullRequestArrowIcon from "@lucide/svelte/icons/git-pull-request-arrow";
  import HistoryIcon from "@lucide/svelte/icons/history";
  import MapPinIcon from "@lucide/svelte/icons/map-pin";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";
  import SparklesIcon from "@lucide/svelte/icons/sparkles";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import XIcon from "@lucide/svelte/icons/x";
  import type { Snippet } from "svelte";

  import { tabIndexAfterKey } from "#lib/components/tab-keys.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  let { tabs }: { tabs: RightPanelTabContent[] } = $props();

  const editor = useLayoutState();
  const openTabId = $derived(
    (tabs.find((tab) => tab.id === editor.rightPanelTab) ?? tabs[0])?.id ?? null,
  );
  /** Three tabs with their numbers have to fit in the panel's width. */
  const isTight = $derived(tabs.length > 2);
  const isTightest = $derived(tabs.length > 3);
  /** The most letters that all labels together have room for, beside two numbers. */
  const mostLabelLetters = 28;
  /** With more only the open tab shows its label, and each other one its icon. */
  const areIconsShown = $derived(
    tabs.reduce((letterCount, tab) => letterCount + tab.label.length, 0) > mostLabelLetters,
  );
  const tabIcons = {
    issues: TriangleAlertIcon,
    history: HistoryIcon,
    discussions: MessageSquareIcon,
    threads: MapPinIcon,
    proposals: GitPullRequestArrowIcon,
    assistant: SparklesIcon,
  } satisfies Record<RightPanelTab, unknown>;

  function selectTabWithKeyboard(event: KeyboardEvent, index: number) {
    const nextTab = tabs[tabIndexAfterKey(event.key, index, tabs.length) ?? -1];
    if (nextTab === undefined) {
      return;
    }
    event.preventDefault();
    editor.setRightPanelTab(nextTab.id);
    document.getElementById(`right-panel-tab-${nextTab.id}`)?.focus();
  }
</script>

<aside
  aria-label={messages.rightPanelTabs}
  data-editor-region="right-panel"
  class="flex w-72 shrink-0 flex-col border-l bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:w-[min(85vw,300px)] max-lg:shadow-xl"
>
  <div class="flex h-10 shrink-0 items-end border-b {isTight ? 'pr-1.5 pl-1' : 'pr-3 pl-2'}">
    <div
      role="tablist"
      aria-label={messages.rightPanelTabs}
      class="flex min-w-0 items-end {isTight ? '' : 'gap-1'}"
    >
      {#each tabs as tab, index (tab.id)}
        {@const isActive = openTabId === tab.id}
        {@const TabIcon = areIconsShown && !isActive ? tabIcons[tab.id] : null}
        <button
          type="button"
          role="tab"
          id="right-panel-tab-{tab.id}"
          aria-selected={isActive}
          aria-controls="right-panel-{tab.id}"
          tabindex={isActive ? 0 : -1}
          title={TabIcon === null ? undefined : tab.label}
          onclick={() => editor.setRightPanelTab(tab.id)}
          onkeydown={(event) => selectTabWithKeyboard(event, index)}
          class="-mb-px flex min-w-0 items-center border-b-2 border-transparent pb-2 text-muted-foreground hover:text-foreground aria-selected:border-blueprint aria-selected:font-medium aria-selected:text-foreground {isTight
            ? `gap-1 text-[13px] ${isTightest ? 'px-1' : 'px-1.5'}`
            : 'gap-1.5 px-2.5 text-sm'}"
        >
          {#if TabIcon}
            <TabIcon aria-hidden="true" class="size-4 shrink-0" />
            <span class="sr-only">{tab.label}</span>
          {:else}
            <span class="truncate">{tab.label}</span>
          {/if}
          {#if tab.count !== undefined}
            <span
              class="shrink-0 rounded-full bg-muted px-1.5 font-mono text-[11px] font-normal text-muted-foreground"
              data-testid="{tab.id}-tab-count"
            >
              {tab.count}{#if tab.countNote}<span class="sr-only">&nbsp;{tab.countNote}</span>{/if}
            </span>
          {/if}
        </button>
      {/each}
    </div>
    <button
      type="button"
      class="ml-auto shrink-0 self-center rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
      aria-label={messages.closeRightPanel}
      onclick={() => editor.setRightPanelOpen(false)}
    >
      <XIcon aria-hidden="true" class="size-4" />
    </button>
  </div>

  {#each tabs as tab (tab.id)}
    <div
      role="tabpanel"
      id="right-panel-{tab.id}"
      aria-labelledby="right-panel-tab-{tab.id}"
      data-tour-stop={tab.id}
      hidden={openTabId !== tab.id}
      class="min-h-0 flex-1"
    >
      {#if tab.isKeptWhileHidden || openTabId === tab.id}
        {@render tab.content()}
      {/if}
    </div>
  {/each}
</aside>
