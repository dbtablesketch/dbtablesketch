<script lang="ts">
  // The Email section of /settings/instance (SV-11.1 to SV-11.4): the mail server, whether email is
  // on, and Send a test email. The password is never filled in, and what the environment sets can
  // be read but not changed. The design preview shows the same section on sample settings.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import type { EmailSettingsState } from "#lib/features/settings/email-settings-state.svelte.ts";
  import SettingSwitch from "#lib/features/settings/setting-switch.svelte";
  import { emailMessages as labels } from "#lib/i18n/email-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import {
    emailFieldWireKeys,
    smtpSecurities,
    type EmailField,
    type SmtpSecurity,
  } from "#lib/server-api/email-settings-client.ts";

  let { emailState }: { emailState: EmailSettingsState } = $props();

  let formElement = $state<HTMLFormElement | null>(null);

  const isBusy = $derived(emailState.isSaving || emailState.isSendingTest);
  const problem = $derived(emailState.saved?.problem ?? null);
  const enabledHint = $derived.by(() => {
    if (emailState.isSetByEnvironment("isEnabled")) {
      return labels.setByEnvironment;
    }
    return emailState.canBeEnabled ? labels.enabledHint : labels.publicUrlMissing;
  });
  const passwordHint = $derived.by(() => {
    if (emailState.isPasswordNeededAgain) {
      return labels.passwordAgain;
    }
    return emailState.saved?.isPasswordSet ? labels.passwordSaved : undefined;
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    await emailState.save();
    await tick();
    formElement?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }
</script>

{#snippet textField(
  field: Exclude<EmailField, "isEnabled" | "security">,
  label: string,
  hint: string | undefined,
)}
  {@const isSetByEnvironment = emailState.isSetByEnvironment(field)}
  <div oninput={() => emailState.edited()}>
    <AccountFormField
      id={`email-${emailFieldWireKeys[field].replace("_", "-")}`}
      type={field === "password" ? "password" : "text"}
      autocomplete={field === "password" ? "new-password" : "off"}
      {label}
      hint={isSetByEnvironment ? labels.setByEnvironment : hint}
      error={emailState.fieldErrors[field]}
      isReadOnly={isSetByEnvironment}
      isDisabled={isBusy}
      bind:value={emailState.form[field]}
    />
  </div>
{/snippet}

<section class="rounded-lg border bg-card p-5 shadow-xs sm:p-6" aria-labelledby="email-heading">
  <h2 id="email-heading" class="text-lg font-semibold tracking-tight">{labels.heading}</h2>
  <p class="mt-1 text-sm text-muted-foreground">{labels.description}</p>

  {#if emailState.loadState === "ready"}
    <form class="mt-6 grid gap-6" bind:this={formElement} onsubmit={save} novalidate>
      {#if emailState.formProblem}
        <FormProblem lines={[emailState.formProblem]} />
      {:else if problem !== null}
        <FormProblem lines={[labels.problems[problem] ?? labels.otherProblem]} />
      {/if}

      <SettingSwitch
        id="email-enabled"
        settingKey={emailFieldWireKeys.isEnabled}
        label={labels.enabledLabel}
        hint={enabledHint}
        error={emailState.fieldErrors.isEnabled}
        bind:isOn={emailState.form.isEnabled}
        onChange={() => emailState.edited()}
        isDisabled={isBusy ||
          emailState.isSetByEnvironment("isEnabled") ||
          !emailState.canBeEnabled}
      />

      <div class="grid gap-4 sm:grid-cols-2">
        {@render textField("host", labels.hostLabel, labels.hostHint)}
        {@render textField("port", labels.portLabel, labels.portHint)}
      </div>
      <div class="grid gap-1.5">
        <Label for="email-security">{labels.securityLabel}</Label>
        <select
          id="email-security"
          class="h-9 w-full rounded-md border bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
          value={emailState.form.security}
          onchange={(event) => emailState.chooseSecurity(event.currentTarget.value as SmtpSecurity)}
          disabled={isBusy || emailState.isSetByEnvironment("security")}
          aria-invalid={emailState.fieldErrors.security ? "true" : undefined}
          aria-describedby={emailState.fieldErrors.security
            ? "email-security-hint email-security-error"
            : "email-security-hint"}
        >
          {#each smtpSecurities as security (security)}
            <option value={security}>{labels.securityNames[security]}</option>
          {/each}
        </select>
        <p id="email-security-hint" class="text-xs text-muted-foreground">
          {emailState.isSetByEnvironment("security")
            ? labels.setByEnvironment
            : labels.securityHint}
        </p>
        {#if emailState.fieldErrors.security}
          <p
            id="email-security-error"
            class="text-sm text-destructive"
            data-field-error={emailFieldWireKeys.security}
          >
            {emailState.fieldErrors.security}
          </p>
        {/if}
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        {@render textField("username", labels.usernameLabel, labels.usernameHint)}
        {@render textField("password", labels.passwordLabel, passwordHint)}
        {@render textField("senderAddress", labels.senderAddressLabel, labels.senderAddressHint)}
        {@render textField("senderName", labels.senderNameLabel, labels.senderNameHint)}
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={isBusy || !emailState.hasChanges}
          aria-busy={emailState.isSaving}
        >
          {#if emailState.isSaving}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.saving}
          {:else}
            {labels.save}
          {/if}
        </Button>
        <p class="text-sm text-muted-foreground" role="status" data-testid="email-saved">
          {emailState.isSavedNoticeShown ? labels.saved : ""}
        </p>
      </div>
    </form>

    <div class="mt-6 grid gap-3 border-t pt-6">
      <div class="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          onclick={() => void emailState.sendTest()}
          disabled={isBusy || emailState.testObstacle !== null}
          aria-busy={emailState.isSendingTest}
          aria-describedby="email-test-hint"
        >
          {#if emailState.isSendingTest}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.sendingTest}
          {:else}
            {labels.sendTest}
          {/if}
        </Button>
        <p id="email-test-hint" class="text-xs text-muted-foreground">
          {emailState.testObstacle ?? labels.testHint}
        </p>
      </div>
      <p class="text-sm" role="status" data-testid="email-test-sent">
        {emailState.testResult?.kind === "sent"
          ? labels.testSent(emailState.testResult.recipient)
          : ""}
      </p>
      {#if emailState.testResult?.kind === "failed"}
        <FormProblem lines={emailState.testResult.lines} />
      {/if}
    </div>
  {:else if emailState.loadState === "failed"}
    <div class="mt-6 grid gap-3">
      <FormProblem lines={[labels.loadFailed]} />
      <div>
        <Button variant="outline" onclick={() => void emailState.load()}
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
