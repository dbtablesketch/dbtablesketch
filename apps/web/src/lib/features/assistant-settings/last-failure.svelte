<script lang="ts">
  // The last question that failed (AI-11.3), in the admin's section and in a person's own (AI-13.8).
  import { describeCheckTime } from "#lib/features/settings/update-check-text.ts";
  import { assistantSettingsMessages as labels } from "#lib/i18n/assistant-settings-messages.ts";
  import type { AssistantFailure } from "#lib/server-api/assistant-settings-client.ts";

  let { failure }: { failure: AssistantFailure } = $props();
</script>

<div class="mt-6 grid gap-1 border-t pt-6 text-sm" data-testid="assistant-last-failure">
  <h3 class="font-medium">{labels.lastFailureHeading}</h3>
  <p>{labels.failures[failure.code] ?? labels.otherFailure}</p>
  <p class="text-xs break-words text-muted-foreground">
    <time datetime={failure.at}>{describeCheckTime(failure.at)}</time>.
    {labels.failureStatusAndCode(failure.status, failure.code)}
  </p>
</div>
