<!-- Before the first message, and after the admin chose another provider: where messages go and what is
  sent (AI-01.6). It stands in place of the field, so nothing can be sent before Continue. -->
<script lang="ts">
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  import type { AssistantProvider } from "./assistant-chat.ts";

  type Props = {
    provider: AssistantProvider;
    /** Whether the person agreed to another provider before. */
    hasProviderChanged: boolean;
    onAgree: () => void;
  };

  let { provider, hasProviderChanged, onAgree }: Props = $props();

  const labels = assistantMessages.consent;
</script>

<section
  aria-labelledby="assistant-consent-heading"
  class="flex flex-col items-start gap-2 text-sm wrap-anywhere"
  data-assistant-consent
>
  <h2 id="assistant-consent-heading" class="font-medium">
    {hasProviderChanged ? labels.changedHeading(provider.host) : labels.heading(provider.host)}
  </h2>
  <p class="text-xs text-muted-foreground">{labels.provider(provider.model)}</p>
  <div class="text-xs text-muted-foreground">
    <p>{labels.sentHeading}</p>
    <ul class="list-disc ps-5">
      {#each labels.sent as sentPart (sentPart)}
        <li>{sentPart}</li>
      {/each}
    </ul>
  </div>
  <Button size="sm" onclick={onAgree}>{labels.agree}</Button>
</section>
