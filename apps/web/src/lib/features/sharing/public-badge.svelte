<script lang="ts">
  // The Public badge beside a public diagram's name in the editor's top bar (DM-09.1, DM-09.2): a
  // button that opens Manage access, or only the word for somebody who may not manage it (TM-03.4).
  // On a narrow screen it is only its icon, and on a phone, where the name needs the room, Share
  // alone is there.
  import GlobeIcon from "@lucide/svelte/icons/globe";

  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import type { DiagramAccess } from "./diagram-access.svelte.ts";

  let { access }: { access: DiagramAccess } = $props();

  const badgeClass =
    "hidden min-w-6 shrink-0 items-center justify-center gap-1 self-center rounded-full border border-blueprint/40 bg-blueprint-soft px-1 py-0.5 text-xs font-medium text-blueprint sm:flex xl:px-1.5";
</script>

{#snippet publicWord()}
  <GlobeIcon aria-hidden="true" class="size-3.5" /><span class="hidden xl:inline"
    >{shareMessages.visibility.public}</span
  >
{/snippet}

{#if access.visibility === "public"}
  {#if access.allowed.manageAccess}
    <button
      type="button"
      class={[
        badgeClass,
        "hover:border-blueprint focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
      ]}
      aria-label={shareMessages.publicBadge}
      title={shareMessages.publicBadge}
      data-public-badge
      onclick={(event) => access.openDialog(event.currentTarget)}
    >
      {@render publicWord()}
    </button>
  {:else}
    <span
      class={badgeClass}
      role="img"
      aria-label={shareMessages.publicOnly}
      title={shareMessages.publicOnly}
      data-public-badge
    >
      {@render publicWord()}
    </span>
  {/if}
{/if}
