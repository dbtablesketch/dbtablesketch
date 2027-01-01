<script lang="ts">
  // A person's own AI key in their settings (AI-13.1, AI-13.5, AI-13.8): a provider from the list, a
  // model and a key, whether the server's AI is used in its place, why the key rests, and Send a test
  // request. The key is never filled in: once it is set, only Replace and Delete are there.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import SettingSwitch from "#lib/features/settings/setting-switch.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { ownAiKeyMessages as labels } from "#lib/i18n/own-ai-key-messages.ts";

  import ConfirmDialog from "./confirm-dialog.svelte";
  import LastFailure from "./last-failure.svelte";
  import { isFocusLost } from "./lost-focus.ts";
  import type { OwnKeyState } from "./own-key-state.svelte.ts";
  import TestRequest from "./test-request.svelte";

  let { keyState }: { keyState: OwnKeyState } = $props();

  let heading = $state<HTMLElement | null>(null);
  let formElement = $state<HTMLFormElement | null>(null);
  let keyInput = $state<HTMLInputElement | null>(null);
  let replaceButton = $state<HTMLElement | null>(null);
  let isDeleteAsked = $state(false);

  const isBusy = $derived(keyState.busyWith !== null);
  const saved = $derived(keyState.saved);
  const modelHint = $derived(labels.modelExamples[keyState.form.provider] ?? labels.modelHint);

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const focusedBefore = document.activeElement;
    await keyState.save();
    await tick();
    const invalidField = formElement?.querySelector<HTMLElement>("[aria-invalid='true']");
    if (invalidField) {
      invalidField.focus();
    } else if (isFocusLost()) {
      const canHaveFocus =
        focusedBefore instanceof HTMLElement &&
        focusedBefore.isConnected &&
        !focusedBefore.matches(":disabled");
      // The field of the key is gone after a save, and Save has nothing to save.
      (canHaveFocus ? focusedBefore : replaceButton)?.focus();
    }
  }

  async function replaceKey() {
    keyState.edited();
    keyState.isReplacingKey = true;
    await tick();
    keyInput?.focus();
  }

  async function keepSavedKey() {
    keyState.keepSavedKey();
    await tick();
    replaceButton?.focus();
  }

  /** For whoever was led here: the heading, so that no key pressed before changes anything. */
  export function focus() {
    heading?.scrollIntoView({ block: "start" });
    heading?.focus({ preventScroll: true });
  }

  /** The button that opened the dialog can be gone with the key. */
  function returnFocus(event: Event) {
    if (keyState.saved?.isKeySet !== true) {
      event.preventDefault();
      heading?.focus();
    }
  }
</script>

{#snippet deleteButton()}
  <Button variant="outline" disabled={isBusy} onclick={() => (isDeleteAsked = true)}>
    {labels.delete}
  </Button>
{/snippet}

<section
  id="own-ai-key"
  class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
  aria-labelledby="own-ai-key-heading"
>
  <h2
    bind:this={heading}
    id="own-ai-key-heading"
    tabindex="-1"
    class="text-lg font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
  >
    {labels.heading}
  </h2>
  <div class="mt-1 grid gap-1 text-sm text-muted-foreground">
    <p>{labels.description}</p>
    <p>{labels.kept}</p>
    <p>{labels.sent}</p>
  </div>

  {#if keyState.loadState === "ready" && saved !== null}
    {#if saved.isKeySet && saved.restReason !== null}
      <p class="mt-6 rounded-md border px-3 py-2 text-sm" data-testid="own-ai-key-rests">
        {labels.rests[saved.restReason]}
      </p>
    {/if}

    {#if keyState.isTurnedOff}
      {#if saved.isKeySet}
        <div class="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <p>{labels.keyIsSet}</p>
          {@render deleteButton()}
        </div>
      {/if}
    {:else}
      <form class="mt-6 grid gap-6" bind:this={formElement} onsubmit={save} novalidate>
        {#if keyState.formProblem !== null}
          <FormProblem lines={[keyState.formProblem]} />
        {/if}

        <div class="grid gap-1.5">
          <Label for="own-ai-key-provider">{labels.providerLabel}</Label>
          <select
            id="own-ai-key-provider"
            class="h-9 w-full rounded-md border bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
            bind:value={keyState.form.provider}
            onchange={() => keyState.edited()}
            disabled={isBusy}
            aria-invalid={keyState.fieldErrors.provider ? "true" : undefined}
            aria-describedby={keyState.fieldErrors.provider
              ? "own-ai-key-provider-hint own-ai-key-provider-error"
              : "own-ai-key-provider-hint"}
          >
            <option value="" disabled>{labels.chooseProvider}</option>
            {#each saved.providers as provider (provider.id)}
              <option value={provider.id}>
                {labels.providerOption(provider.name, provider.host)}
              </option>
            {/each}
          </select>
          <p id="own-ai-key-provider-hint" class="text-xs text-muted-foreground">
            {labels.providerHint}
          </p>
          {#if keyState.fieldErrors.provider}
            <p
              id="own-ai-key-provider-error"
              class="text-sm text-destructive"
              data-field-error="provider"
            >
              {keyState.fieldErrors.provider}
            </p>
          {/if}
          <div
            class={keyState.isUnencrypted ? undefined : "sr-only"}
            role="status"
            data-testid="own-ai-key-unencrypted"
          >
            {#if keyState.isUnencrypted}
              <p class="rounded-md border px-3 py-2 text-sm">{labels.unencrypted}</p>
            {/if}
          </div>
        </div>

        <div oninput={() => keyState.edited()}>
          <AccountFormField
            id="own-ai-key-model"
            autocomplete="off"
            label={labels.modelLabel}
            hint={modelHint}
            error={keyState.fieldErrors.model}
            isDisabled={isBusy}
            bind:value={keyState.form.model}
          />
        </div>

        <div class="grid gap-3">
          {#if keyState.isKeyFieldShown}
            <div oninput={() => keyState.edited()}>
              <AccountFormField
                id="own-ai-key-key"
                isSecret
                autocomplete="off"
                label={labels.keyLabel}
                hint={keyState.keyHint}
                error={keyState.fieldErrors.key}
                isDisabled={isBusy}
                bind:value={keyState.form.key}
                bind:input={keyInput}
              />
            </div>
          {/if}
          {#if saved.isKeySet}
            <div class="flex flex-wrap items-center gap-3 text-sm">
              <p>{labels.keyIsSet}</p>
              {#if !keyState.isKeyFieldShown}
                <Button
                  bind:ref={replaceButton}
                  variant="outline"
                  disabled={isBusy}
                  onclick={() => void replaceKey()}
                >
                  {labels.replace}
                </Button>
              {:else if !keyState.isKeyNeeded}
                <Button variant="outline" disabled={isBusy} onclick={() => void keepSavedKey()}>
                  {labels.keepKey}
                </Button>
              {/if}
              {@render deleteButton()}
            </div>
          {/if}
        </div>

        {#if saved.isKeySet && (saved.instanceProvider !== null || saved.usesInstance)}
          <SettingSwitch
            id="own-ai-key-uses-instance"
            settingKey="uses_instance"
            label={labels.usesInstanceLabel}
            hint={saved.instanceProvider === null
              ? labels.usesMissingInstanceHint
              : labels.usesInstanceHint(saved.instanceProvider.host, saved.instanceProvider.model)}
            bind:isOn={keyState.form.usesInstance}
            onChange={() => keyState.edited()}
            isDisabled={isBusy}
          />
        {/if}

        <div>
          <Button
            type="submit"
            disabled={isBusy || !keyState.hasChanges}
            aria-busy={keyState.busyWith === "saving"}
          >
            {#if keyState.busyWith === "saving"}
              <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.saving}
            {:else}
              {labels.save}
            {/if}
          </Button>
        </div>
      </form>
    {/if}

    <p
      class="mt-3 text-sm text-muted-foreground empty:mt-0"
      role="status"
      data-testid="own-ai-key-notice"
    >
      {keyState.notice}
    </p>

    {#if !keyState.isTurnedOff}
      <TestRequest
        {isBusy}
        isSending={keyState.busyWith === "testing"}
        obstacle={keyState.testObstacle}
        hint={labels.testHint}
        result={keyState.testResult}
        onSend={() => keyState.sendTest()}
      />
      {#if saved.lastFailure !== null}
        <LastFailure failure={saved.lastFailure} />
      {/if}
    {/if}
  {:else if keyState.loadState === "failed"}
    <div class="mt-6 grid gap-3">
      <FormProblem lines={[labels.loadFailed]} />
      <div>
        <Button variant="outline" onclick={() => void keyState.load()}>
          {messages.settingsPages.tryAgain}
        </Button>
      </div>
    </div>
  {:else}
    <p class="mt-6 flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{messages.settingsPages
        .loading}
    </p>
  {/if}
</section>

<ConfirmDialog
  bind:isOpen={isDeleteAsked}
  title={labels.deleteTitle}
  description={labels.deleteDescription}
  cancelLabel={labels.cancel}
  confirmLabel={labels.deleteConfirm}
  busyLabel={labels.deleting}
  onConfirm={() => keyState.deleteKey()}
  onReturnFocus={returnFocus}
/>
