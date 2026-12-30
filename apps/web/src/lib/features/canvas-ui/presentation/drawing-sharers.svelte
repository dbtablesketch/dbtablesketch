<script lang="ts">
  // Who else shares their drawings, as a line of the presentation bar, and that one's own are too many
  // (RT-09.5, RT-09.7). A screen reader hears who started and who stopped.
  import { untrack } from "svelte";

  import { drawingSharingMessages } from "./drawing-sharing-messages.ts";

  type Props = {
    sharerNames: readonly string[];
    tooManyDrawings: boolean;
  };

  let { sharerNames, tooManyDrawings }: Props = $props();

  let announcement = $state("");
  let announcedNames: readonly string[] = [];

  /** `names` without one of each of `takenNames`: two people can have the same name. */
  function withoutNames(names: readonly string[], takenNames: readonly string[]): string[] {
    const remainingNames = [...names];
    for (const takenName of takenNames) {
      const place = remainingNames.indexOf(takenName);
      if (place >= 0) {
        remainingNames.splice(place, 1);
      }
    }
    return remainingNames;
  }

  // After the live region is on the page, so that those who share already are heard too.
  $effect(() => {
    const names = sharerNames;
    untrack(() => {
      const started = withoutNames(names, announcedNames);
      const stopped = withoutNames(announcedNames, names);
      announcedNames = names;
      if (started.length > 0 || stopped.length > 0) {
        announcement = [
          ...(started.length > 0 ? [drawingSharingMessages.started(started)] : []),
          ...(stopped.length > 0 ? [drawingSharingMessages.stopped(stopped)] : []),
        ].join(" ");
      }
    });
  });
</script>

<span role="status" class="sr-only" data-sharers-announcement>{announcement}</span>
<span role="alert" class={tooManyDrawings ? "bar-line text-destructive" : "sr-only"}
  >{tooManyDrawings ? drawingSharingMessages.tooManyDrawings : ""}</span
>
{#if sharerNames.length > 0}
  <!-- The live region says it, and only what changed. -->
  <span class="bar-line text-muted-foreground" data-drawing-sharers
    >{drawingSharingMessages.areSharing(sharerNames)}</span
  >
{/if}

<style>
  /* A line of its own under the buttons, which never makes the bar wider than they do. */
  .bar-line {
    width: 0;
    min-width: 100%;
    padding-inline: 0.5rem;
    text-align: center;
    font-size: 0.75rem;
    line-height: 1.25rem;
    overflow-wrap: anywhere;
  }
</style>
