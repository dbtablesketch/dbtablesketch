<script lang="ts">
  // The badge beside the diagram's name for somebody who cannot change it (TM-03.4): "View only" or
  // "Can comment". On a narrow screen it is only its icon; screen readers always hear the words and
  // what they mean.
  import EyeIcon from "@lucide/svelte/icons/eye";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";

  import { peopleMessages } from "#lib/i18n/people-messages.ts";

  import type { DiagramAccess } from "./diagram-access.svelte.ts";

  let { access }: { access: DiagramAccess } = $props();
</script>

{#if !access.isEnded && (access.level === "view" || access.level === "comment")}
  {@const Icon = access.level === "view" ? EyeIcon : MessageSquareIcon}
  <span
    class="flex min-w-6 shrink-0 items-center justify-center gap-1 self-center rounded-full border bg-muted px-1 py-0.5 text-xs font-medium text-foreground xl:px-1.5"
    title={`${peopleMessages.levelBadges[access.level]}. ${peopleMessages.cannotChange}`}
    data-level-badge={access.level}
  >
    <Icon aria-hidden="true" class="size-3.5" /><span class="max-xl:sr-only"
      >{peopleMessages.levelBadges[access.level]}</span
    ><span class="sr-only">. {peopleMessages.cannotChange}</span>
  </span>
{/if}
