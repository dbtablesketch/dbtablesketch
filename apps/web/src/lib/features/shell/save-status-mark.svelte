<script lang="ts">
  // The save status where the top bar has no room for its words (PG-11.5): an icon whose name and
  // tooltip say them. A click saves, as on the words.
  import CheckIcon from "@lucide/svelte/icons/check";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import SaveIcon from "@lucide/svelte/icons/save";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";

  import type { SaveStatus } from "#lib/features/diagrams/save-places.ts";

  type Props = {
    kind: SaveStatus["kind"];
    /** The status in words. */
    label: string;
    title: string;
    /** Left out where nothing can be saved: the mark is then no button. */
    onclick?: () => void;
  };

  let { kind, label, title, onclick }: Props = $props();

  const Icon = $derived.by(() => {
    switch (kind) {
      case "saved":
        return CheckIcon;
      case "saving":
        return LoaderCircleIcon;
      case "never_saved":
      case "unsaved":
        return SaveIcon;
      default:
        return TriangleAlertIcon;
    }
  });
  const markClass = $derived([
    "flex size-6 shrink-0 items-center justify-center self-center rounded-md lg:hidden",
    kind === "not_saved"
      ? "text-destructive"
      : kind === "saved" || kind === "saving"
        ? "text-muted-foreground"
        : "text-foreground",
  ]);
</script>

{#if onclick}
  <button
    type="button"
    class={[
      markClass,
      "hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
    ]}
    aria-label={label}
    {title}
    data-testid="saved-state-mark"
    {onclick}
  >
    <Icon aria-hidden="true" class="size-4" />
  </button>
{:else}
  <span class={markClass} role="img" aria-label={label} {title} data-testid="saved-state-mark">
    <Icon aria-hidden="true" class="size-4" />
  </span>
{/if}
