<script lang="ts">
  // How many follow this person, with their names in a tooltip (RT-08.5): beside the avatars in the top
  // bar, and in the presentation bar, since the top bar is not there while presenting.
  import EyeIcon from "@lucide/svelte/icons/eye";

  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import { presenceMessages } from "./presence-messages.ts";
  import type { PresentPerson } from "./present-people-list.ts";

  type Props = {
    followers: readonly PresentPerson[];
    /** Where the tooltip opens. */
    side: "top" | "bottom";
  };

  let { followers, side }: Props = $props();
</script>

{#if followers.length > 0}
  <Tooltip.Provider>
    <Tooltip.Root>
      <!-- A button, so that Tab reaches it and its names. -->
      <Tooltip.Trigger
        class="flex h-6 shrink-0 cursor-default items-center gap-1 rounded-full border bg-muted px-1.5 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        aria-label={presenceMessages.followersLabel(followers.map(({ name }) => name))}
        data-followers
      >
        <EyeIcon aria-hidden="true" class="size-3.5" />
        {followers.length}
      </Tooltip.Trigger>
      <!-- Not at the end of the page, so it stays inside a landmark. -->
      <Tooltip.Content {side} sideOffset={4} portalProps={{ disabled: true }}>
        <span class="flex flex-col">
          <span class="font-medium">{presenceMessages.followerCount(followers.length)}</span>
          {#each followers as follower (follower.userId)}
            <span class="break-words">{follower.name}</span>
          {/each}
        </span>
      </Tooltip.Content>
    </Tooltip.Root>
  </Tooltip.Provider>
{/if}
