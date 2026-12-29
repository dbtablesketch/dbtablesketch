<script lang="ts">
  // The Assistant section of /settings/instance (AI-01.1 to AI-01.3, AI-11.1 to AI-11.3, AI-11.8): the
  // provider, whether the assistant is on, the last failure, the numbers of 30 days and Send a test
  // request. The key is never filled in, and what the environment sets can be read but not changed. Only
  // the design preview shows it yet.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import SettingSwitch from "#lib/features/settings/setting-switch.svelte";
  import { describeCheckTime } from "#lib/features/settings/update-check-text.ts";
  import { assistantSettingsMessages as labels } from "#lib/i18n/assistant-settings-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import {
    assistantFieldWireKeys,
    providerKinds,
    type AssistantField,
  } from "#lib/server-api/assistant-settings-client.ts";

  import type { AssistantSettingsState } from "./assistant-settings-state.svelte.ts";

  let { assistantState }: { assistantState: AssistantSettingsState } = $props();

  let formElement = $state<HTMLFormElement | null>(null);

  const isBusy = $derived(assistantState.isSaving || assistantState.isSendingTest);
  const problem = $derived(assistantState.saved?.problem ?? null);
  const lastFailure = $derived(assistantState.saved?.lastFailure ?? null);
  const recentUsage = $derived(assistantState.saved?.recentUsage ?? null);
  const usageRows = ["messages", "inputTokens", "outputTokens"] as const;
  const keyHint = $derived.by(() => {
    if (assistantState.isKeyNeededAgain) {
      return labels.keyAgain;
    }
    return assistantState.saved?.isKeySet ? labels.keySaved : labels.keyHint;
  });
  const canForgetKey = $derived(
    !assistantState.isSetByEnvironment("key") &&
      (assistantState.saved?.isKeySet === true || problem === "key_required"),
  );

  async function save(event: SubmitEvent) {
    event.preventDefault();
    await assistantState.save();
    await tick();
    formElement?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }
</script>

{#snippet textField(
  field: Exclude<AssistantField, "isEnabled" | "kind">,
  label: string,
  hint: string,
)}
  {@const isSetByEnvironment = assistantState.isSetByEnvironment(field)}
  <div oninput={() => assistantState.edited()}>
    <AccountFormField
      id={`assistant-${assistantFieldWireKeys[field].replaceAll("_", "-")}`}
      type={field === "key" ? "password" : "text"}
      autocomplete={field === "key" ? "new-password" : "off"}
      {label}
      hint={isSetByEnvironment ? labels.setByEnvironment : hint}
      error={assistantState.fieldErrors[field]}
      isReadOnly={isSetByEnvironment}
      isDisabled={isBusy || (field === "key" && assistantState.form.isKeyForgotten)}
      bind:value={assistantState.form[field]}
    />
  </div>
{/snippet}

<section class="rounded-lg border bg-card p-5 shadow-xs sm:p-6" aria-labelledby="assistant-heading">
  <h2 id="assistant-heading" class="text-lg font-semibold tracking-tight">{labels.heading}</h2>
  <p class="mt-1 text-sm text-muted-foreground">{labels.description}</p>

  {#if assistantState.loadState === "ready"}
    <form class="mt-6 grid gap-6" bind:this={formElement} onsubmit={save} novalidate>
      {#if assistantState.formProblem}
        <FormProblem lines={[assistantState.formProblem]} />
      {:else if problem !== null}
        <FormProblem lines={[labels.problems[problem] ?? labels.otherProblem]} />
      {/if}

      <SettingSwitch
        id="assistant-enabled"
        settingKey={assistantFieldWireKeys.isEnabled}
        label={labels.enabledLabel}
        hint={assistantState.isSetByEnvironment("isEnabled")
          ? labels.setByEnvironment
          : labels.enabledHint}
        error={assistantState.fieldErrors.isEnabled}
        bind:isOn={assistantState.form.isEnabled}
        onChange={() => assistantState.edited()}
        isDisabled={isBusy || assistantState.isSetByEnvironment("isEnabled")}
      />

      <div class="grid gap-1.5">
        <Label for="assistant-kind">{labels.kindLabel}</Label>
        <select
          id="assistant-kind"
          class="h-9 w-full rounded-md border bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
          bind:value={assistantState.form.kind}
          onchange={() => assistantState.edited()}
          disabled={isBusy || assistantState.isSetByEnvironment("kind")}
          aria-invalid={assistantState.fieldErrors.kind ? "true" : undefined}
          aria-describedby={assistantState.fieldErrors.kind
            ? "assistant-kind-hint assistant-kind-error"
            : "assistant-kind-hint"}
        >
          {#each providerKinds as kind (kind)}
            <option value={kind}>{labels.kindNames[kind]}</option>
          {/each}
        </select>
        <p id="assistant-kind-hint" class="text-xs text-muted-foreground">
          {assistantState.isSetByEnvironment("kind") ? labels.setByEnvironment : labels.kindHint}
        </p>
        {#if assistantState.fieldErrors.kind}
          <p
            id="assistant-kind-error"
            class="text-sm text-destructive"
            data-field-error={assistantFieldWireKeys.kind}
          >
            {assistantState.fieldErrors.kind}
          </p>
        {/if}
      </div>

      {@render textField(
        "address",
        labels.addressLabel,
        labels.addressHints[assistantState.form.kind],
      )}
      <div class="grid gap-4 sm:grid-cols-2">
        {@render textField("model", labels.modelLabel, labels.modelHint)}
        {@render textField("key", labels.keyLabel, keyHint)}
      </div>
      {#if canForgetKey}
        <SettingSwitch
          id="assistant-forget-key"
          settingKey="forget_key"
          label={labels.forgetKeyLabel}
          hint={labels.forgetKeyHint}
          bind:isOn={
            () => assistantState.form.isKeyForgotten,
            (isKeyForgotten) => {
              assistantState.form.isKeyForgotten = isKeyForgotten;
              assistantState.form.key = "";
            }
          }
          onChange={() => assistantState.edited()}
          isDisabled={isBusy}
        />
      {/if}
      <div
        class={assistantState.isKeyUnencrypted ? undefined : "sr-only"}
        role="status"
        data-testid="assistant-unencrypted"
      >
        {#if assistantState.isKeyUnencrypted}
          <p class="rounded-md border px-3 py-2 text-sm">{labels.unencryptedKey}</p>
        {/if}
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        {@render textField(
          "maxAnswerTokens",
          labels.maxAnswerTokensLabel,
          labels.maxAnswerTokensHint,
        )}
        {@render textField("messagesPerDay", labels.messagesPerDayLabel, labels.messagesPerDayHint)}
        {#if assistantState.form.kind === "openai_compatible"}
          {@render textField(
            "reasoningEffort",
            labels.reasoningEffortLabel,
            labels.reasoningEffortHint,
          )}
        {/if}
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={isBusy || !assistantState.hasChanges}
          aria-busy={assistantState.isSaving}
        >
          {#if assistantState.isSaving}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.saving}
          {:else}
            {labels.save}
          {/if}
        </Button>
        <p class="text-sm text-muted-foreground" role="status" data-testid="assistant-saved">
          {assistantState.isSavedNoticeShown ? labels.saved : ""}
        </p>
      </div>
    </form>

    <div class="mt-6 grid gap-3 border-t pt-6">
      <div class="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          onclick={() => void assistantState.sendTest()}
          disabled={isBusy || assistantState.testObstacle !== null}
          aria-busy={assistantState.isSendingTest}
          aria-describedby="assistant-test-hint"
        >
          {#if assistantState.isSendingTest}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.sendingTest}
          {:else}
            {labels.sendTest}
          {/if}
        </Button>
        <p id="assistant-test-hint" class="text-xs text-muted-foreground">
          {assistantState.testObstacle ?? labels.testHint}
        </p>
      </div>
      <p class="text-sm break-words" role="status" data-testid="assistant-test-passed">
        {assistantState.testResult?.kind === "passed"
          ? labels.testPassed(assistantState.testResult.model)
          : ""}
      </p>
      {#if assistantState.testResult?.kind === "failed"}
        <FormProblem lines={assistantState.testResult.lines} />
      {/if}
    </div>

    {#if lastFailure !== null}
      <div class="mt-6 grid gap-1 border-t pt-6 text-sm" data-testid="assistant-last-failure">
        <h3 class="font-medium">{labels.lastFailureHeading}</h3>
        <p>{labels.failures[lastFailure.code] ?? labels.otherFailure}</p>
        <p class="text-xs break-words text-muted-foreground">
          <time datetime={lastFailure.at}>{describeCheckTime(lastFailure.at)}</time>.
          {labels.failureStatusAndCode(lastFailure.status, lastFailure.code)}
        </p>
      </div>
    {/if}

    {#if recentUsage !== null}
      <div class="mt-6 grid gap-2 border-t pt-6 text-sm" data-testid="assistant-recent-usage">
        <h3 class="font-medium">{labels.recentUsageHeading}</h3>
        <dl class="grid gap-3 sm:grid-cols-3">
          {#each usageRows as row (row)}
            <div>
              <dt class="text-xs text-muted-foreground">{labels.recentUsageLabels[row]}</dt>
              <dd class="tabular-nums">{labels.usageCount(recentUsage[row])}</dd>
            </div>
          {/each}
        </dl>
        <p class="text-xs text-muted-foreground">{labels.recentUsageHint}</p>
      </div>
    {/if}
  {:else if assistantState.loadState === "failed"}
    <div class="mt-6 grid gap-3">
      <FormProblem lines={[labels.loadFailed]} />
      <div>
        <Button variant="outline" onclick={() => void assistantState.load()}
          >{messages.settingsPages.tryAgain}</Button
        >
      </div>
    </div>
  {:else}
    <p class="mt-6 flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{messages.settingsPages
        .loading}
    </p>
  {/if}
</section>
