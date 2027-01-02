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
    /** What is sent as soon as the person agrees, if they chose something to send (AI-02.2). */
    waitingMessage: string | null;
    onAgree: () => void;
  };

  let { provider, hasProviderChanged, waitingMessage, onAgree }: Props = $props();

  const labels = assistantMessages.consent;
  let heading = $state<HTMLElement | null>(null);

  /** The heading and not the button, so that no key pressed before agrees to anything. */
  export function focus() {
    heading?.focus();
  }
</script>

<section
  aria-labelledby="assistant-consent-heading"
  class="flex flex-col items-start gap-2 text-sm wrap-anywhere"
  data-assistant-consent
>
  <h2
    bind:this={heading}
    id="assistant-consent-heading"
    tabindex="-1"
    aria-describedby={waitingMessage === null ? undefined : "assistant-consent-waiting"}
    class="font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
  >
    {hasProviderChanged ? labels.changedHeading(provider.host) : labels.heading(provider.host)}
  </h2>
  <p class="text-xs text-muted-foreground">
    {provider.keyOwner === "own"
      ? labels.ownProvider(provider.model)
      : labels.provider(provider.model)}
  </p>
  <div class="text-xs text-muted-foreground">
    <p>{labels.sentHeading}</p>
    <ul class="list-disc ps-5">
      {#each labels.sent as sentPart (sentPart)}
        <li>{sentPart}</li>
      {/each}
    </ul>
  </div>
  {#if waitingMessage !== null}
    <p id="assistant-consent-waiting" class="text-xs" data-waiting-message>
      {labels.alsoSends(waitingMessage)}
    </p>
  {/if}
  <Button
    size="sm"
    aria-describedby={waitingMessage === null ? undefined : "assistant-consent-waiting"}
    onclick={onAgree}
  >
    {labels.agree}
  </Button>
</section>
