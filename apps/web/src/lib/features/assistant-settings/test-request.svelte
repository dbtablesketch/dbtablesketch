<script lang="ts">
  // Send a test request and what came of it (AI-11.1), in the admin's section and in a person's own
  // (AI-13.8).
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { assistantSettingsMessages as labels } from "#lib/i18n/assistant-settings-messages.ts";

  import { isFocusLost } from "./lost-focus.ts";
  import type { TestRequestResult } from "./test-failure-lines.ts";

  type Props = {
    isBusy: boolean;
    isSending: boolean;
    /** Why none can be sent now, in place of the hint. */
    obstacle: string | null;
    hint: string;
    result: TestRequestResult | null;
    onSend: () => Promise<void>;
  };

  let { isBusy, isSending, obstacle, hint, result, onSend }: Props = $props();

  let sendButton = $state<HTMLElement | null>(null);

  async function send() {
    await onSend();
    await tick();
    if (isFocusLost()) {
      sendButton?.focus();
    }
  }
</script>

<div class="mt-6 grid gap-3 border-t pt-6">
  <div class="flex flex-wrap items-center gap-3">
    <Button
      bind:ref={sendButton}
      variant="outline"
      onclick={() => void send()}
      disabled={isBusy || obstacle !== null}
      aria-busy={isSending}
      aria-describedby="assistant-test-hint"
    >
      {#if isSending}
        <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.sendingTest}
      {:else}
        {labels.sendTest}
      {/if}
    </Button>
    <p id="assistant-test-hint" class="text-xs text-muted-foreground">{obstacle ?? hint}</p>
  </div>
  <p class="text-sm break-words" role="status" data-testid="assistant-test-passed">
    {result?.kind === "passed" ? labels.testPassed(result.model) : ""}
  </p>
  {#if result?.kind === "failed"}
    <FormProblem lines={result.lines} />
  {/if}
</div>
