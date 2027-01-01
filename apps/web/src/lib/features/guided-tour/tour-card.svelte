<script lang="ts">
  // The tour's only offer (NV-10.1): a card in the start page, which covers nothing. Either button takes
  // it away.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { tourCardMessages } from "#lib/i18n/tour-card-messages.ts";

  type Props = { onStart: () => void; onDecline: () => void };

  let { onStart, onDecline }: Props = $props();
  const headingId = $props.id();
</script>

<section
  aria-labelledby={headingId}
  data-tour-card
  class="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
>
  <div>
    <h2 id={headingId} class="font-medium">{tourCardMessages.title}</h2>
    <p class="mt-1 text-sm text-muted-foreground">{tourCardMessages.text}</p>
  </div>
  <div class="flex shrink-0 flex-wrap gap-2">
    <Button size="sm" onclick={onStart}>{tourCardMessages.start}</Button>
    <Button size="sm" variant="ghost" onclick={onDecline}>{tourCardMessages.decline}</Button>
  </div>
</section>
