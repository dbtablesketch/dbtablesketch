<script lang="ts">
  // The instance section (/settings/instance, SV-05.1): the admin's settings for everyone on this
  // server, Public sign-up (SV-05.5), accounts by invitation (TM-01.5), the playground (PG-01.5) with its table cap (PG-02.1) and the
  // expiry of its snapshot links (PG-05.1), the API for programs (AP-10.8) with its limit (AP-10.3) and its links without a token (MC-02.5), the update check mode (SV-08.1) and the days the audit
  // log keeps (SV-12.6), then Email
  // (SV-11, email-section.svelte), Single sign-on (TM-08, single-sign-on-section.svelte), the Assistant (AI-01, assistant-section.svelte) and the Updates
  // section (SV-08.2, SV-08.6, SV-08.7): the running version, Check for updates and the last result.
  // Save sends only the changed settings and shows the values the server saved, or its error
  // under the refused setting (decision D6). Anyone but the admin is sent to /settings/account
  // before anything shows (SV-08.8).
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { onMount } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { loadAssistantSection } from "#lib/features/assistant-settings/load-assistant-settings.ts";
  import EmailSection from "#lib/features/settings/email-section.svelte";
  import { EmailSettingsState } from "#lib/features/settings/email-settings-state.svelte.ts";
  import { loadSingleSignOnSection } from "#lib/features/settings/load-single-sign-on.ts";
  import NumberSettingField from "#lib/features/settings/number-setting-field.svelte";
  import SettingSwitch from "#lib/features/settings/setting-switch.svelte";
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import UpdatesSection from "#lib/features/settings/updates-section.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { EmailSettingsClient } from "#lib/server-api/email-settings-client.ts";
  import {
    InstanceSettingsClient,
    instanceSettingWireKeys,
    type InstanceSettings,
    type UpdateCheckMode,
  } from "#lib/server-api/instance-settings-client.ts";
  import { AuthRequestError, type FieldError } from "#lib/server-api/server-api-request.ts";
  import {
    UpdateCheckClient,
    type UpdateCheckStatus,
  } from "#lib/server-api/update-check-client.ts";

  const labels = messages.settingsPages;
  const session = useSettingsSession();
  const settingsClient = new InstanceSettingsClient(messages.accountPages);
  const updateCheckClient = new UpdateCheckClient(messages.accountPages);
  const emailClient = new EmailSettingsClient(messages.accountPages);
  const emailState = new EmailSettingsState(
    {
      readSettings: () => emailClient.readSettings(),
      saveSettings: (changes) => emailClient.saveSettings(changes),
      sendTestMail: () => emailClient.sendTestMail(),
      onForbidden: leaveToAccount,
    },
    messages.accountPages.unexpectedAnswer,
  );

  function leaveToAccount() {
    void goto(resolve("/settings/account"), { replaceState: true });
  }

  // The navigation shows Notifications as soon as email is turned on here (AC-06).
  $effect(() => {
    const { saved } = emailState;
    if (saved !== null) {
      session.isEmailOn = saved.isEnabled && saved.isPublicUrlSet && saved.problem === null;
    }
  });

  /** The three update check modes with their labels and hints, in the order the page shows them. */
  const updateCheckChoices: Array<{ mode: UpdateCheckMode; label: string; hint: string }> = [
    { mode: "off", label: labels.updateCheckOff, hint: labels.updateCheckOffHint },
    { mode: "manual", label: labels.updateCheckManual, hint: labels.updateCheckManualHint },
    { mode: "daily", label: labels.updateCheckDaily, hint: labels.updateCheckDailyHint },
  ];

  /** Whether the saved settings are known yet. */
  let loadState = $state<"loading" | "ready" | "failed">("loading");
  /** The settings as the server last answered them. */
  let savedSettings = $state<InstanceSettings | null>(null);

  let isSignUpOpen = $state(false);
  let canInvitationsCreateAccounts = $state(true);
  let isPlaygroundOpen = $state(true);
  /** The table cap as it is typed; empty is no cap. */
  let tableCapText = $state("");
  let isSnapshotExpiryOn = $state(false);
  let isApiOpen = $state(true);
  /** The API's limit as it is typed; empty is no limit. */
  let apiLimitText = $state("");
  let isMcpAnonymous = $state(false);
  let updateCheck = $state<UpdateCheckMode>("off");
  /** The days as they are typed. */
  let auditDaysText = $state("");
  let isSaving = $state(false);
  let isSavedNoticeShown = $state(false);
  /** The server's errors by the setting's API key (`sign_up_open`). */
  let fieldErrors = $state<Record<string, FieldError>>({});
  let formProblem = $state<string | null>(null);

  /** The Updates section's status; a failed read shows a message there, not on the page. */
  let updateStatusState = $state<"loading" | "ready" | "failed">("loading");
  let updateStatus = $state<UpdateCheckStatus | null>(null);
  let isCheckingForUpdates = $state(false);
  let checkProblem = $state<string | null>(null);

  /** The typed cap: null for none, NaN for a text that is no such number. */
  const tableCap = $derived(optionalNumberOf(tableCapText));
  /** The typed limit of the API, read as the cap is. */
  const apiRequestsPerMinute = $derived(optionalNumberOf(apiLimitText));
  /** The typed days: NaN for a text that is no whole number, also for none. */
  const auditDays = $derived(wholeNumberOf(auditDaysText));

  function optionalNumberOf(text: string): number | null {
    return text.trim() === "" ? null : wholeNumberOf(text);
  }

  function wholeNumberOf(text: string): number {
    const typedText = text.trim();
    return /^\d{1,9}$/.test(typedText) ? Number(typedText) : Number.NaN;
  }

  /** Only the settings that differ from the saved ones, which is what Save sends. */
  const changes = $derived.by(() => {
    const changedSettings: Partial<InstanceSettings> = {};
    if (savedSettings === null) {
      return changedSettings;
    }
    if (isSignUpOpen !== savedSettings.isSignUpOpen) {
      changedSettings.isSignUpOpen = isSignUpOpen;
    }
    if (canInvitationsCreateAccounts !== savedSettings.canInvitationsCreateAccounts) {
      changedSettings.canInvitationsCreateAccounts = canInvitationsCreateAccounts;
    }
    if (isPlaygroundOpen !== savedSettings.isPlaygroundOpen) {
      changedSettings.isPlaygroundOpen = isPlaygroundOpen;
    }
    if (tableCap !== savedSettings.playgroundTableCap) {
      changedSettings.playgroundTableCap = tableCap;
    }
    if (isSnapshotExpiryOn !== savedSettings.isSnapshotExpiryOn) {
      changedSettings.isSnapshotExpiryOn = isSnapshotExpiryOn;
    }
    if (isApiOpen !== savedSettings.isApiOpen) {
      changedSettings.isApiOpen = isApiOpen;
    }
    if (apiRequestsPerMinute !== savedSettings.apiRequestsPerMinute) {
      changedSettings.apiRequestsPerMinute = apiRequestsPerMinute;
    }
    if (isMcpAnonymous !== savedSettings.isMcpAnonymous) {
      changedSettings.isMcpAnonymous = isMcpAnonymous;
    }
    if (updateCheck !== savedSettings.updateCheck) {
      changedSettings.updateCheck = updateCheck;
    }
    if (auditDays !== savedSettings.auditDays) {
      changedSettings.auditDays = auditDays;
    }
    return changedSettings;
  });
  const hasChanges = $derived(Object.keys(changes).length > 0);
  const updateCheckErrorMessage = $derived(
    fieldErrors[instanceSettingWireKeys.updateCheck]?.message,
  );

  onMount(() => {
    if (!session.isAdmin) {
      void goto(resolve("/settings/account"), { replaceState: true });
      return;
    }
    void loadSettings();
  });

  async function loadSettings() {
    loadState = "loading";
    try {
      showSettings(await settingsClient.readSettings());
      loadState = "ready";
      void loadUpdateStatus();
      void emailState.load();
    } catch (error) {
      if (await leaveWhenForbidden(error)) {
        return;
      }
      loadState = "failed";
    }
  }

  function showSettings(settings: InstanceSettings) {
    savedSettings = settings;
    isSignUpOpen = settings.isSignUpOpen;
    canInvitationsCreateAccounts = settings.canInvitationsCreateAccounts;
    isPlaygroundOpen = settings.isPlaygroundOpen;
    tableCapText = settings.playgroundTableCap?.toString() ?? "";
    isSnapshotExpiryOn = settings.isSnapshotExpiryOn;
    isApiOpen = settings.isApiOpen;
    apiLimitText = settings.apiRequestsPerMinute?.toString() ?? "";
    isMcpAnonymous = settings.isMcpAnonymous;
    updateCheck = settings.updateCheck;
    auditDaysText = settings.auditDays.toString();
  }

  /** Reads the Updates section's status (after the settings load and after every save). */
  async function loadUpdateStatus() {
    try {
      updateStatus = await updateCheckClient.readStatus();
      updateStatusState = "ready";
    } catch (error) {
      if (await leaveWhenForbidden(error)) {
        return;
      }
      updateStatusState = "failed";
    }
  }

  /** Check for updates: the server asks GitHub, or answers its cached result (SV-08.3). */
  async function checkForUpdates() {
    if (isCheckingForUpdates) {
      return;
    }
    isCheckingForUpdates = true;
    checkProblem = null;
    try {
      updateStatus = await updateCheckClient.checkNow();
      updateStatusState = "ready";
    } catch (error) {
      if (await leaveWhenForbidden(error)) {
        return;
      }
      checkProblem =
        error instanceof AuthRequestError ? error.message : messages.accountPages.unexpectedAnswer;
    } finally {
      isCheckingForUpdates = false;
    }
  }

  /** The server refused the admin's role (it changed since the page loaded): opens Account. */
  async function leaveWhenForbidden(error: unknown): Promise<boolean> {
    if (error instanceof AuthRequestError && error.code === "forbidden") {
      await goto(resolve("/settings/account"), { replaceState: true });
      return true;
    }
    return false;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (isSaving || !hasChanges) {
      return;
    }
    isSavedNoticeShown = false;
    fieldErrors = {};
    formProblem = null;
    // JSON has no NaN: it would be sent as null, which is no cap and no limit.
    if (Number.isNaN(tableCap)) {
      fieldErrors[instanceSettingWireKeys.playgroundTableCap] = {
        code: "playground_table_cap_invalid",
        message: labels.playgroundTableCapInvalid,
      };
    }
    if (Number.isNaN(apiRequestsPerMinute)) {
      fieldErrors[instanceSettingWireKeys.apiRequestsPerMinute] = {
        code: "api_requests_per_minute_invalid",
        message: labels.apiRequestsPerMinuteInvalid,
      };
    }
    if (Number.isNaN(auditDays)) {
      fieldErrors[instanceSettingWireKeys.auditDays] = {
        code: "audit_days_invalid",
        message: labels.auditDaysInvalid,
      };
    }
    if (Object.keys(fieldErrors).length > 0) {
      return;
    }
    isSaving = true;
    try {
      showSettings(await settingsClient.saveSettings(changes));
      isSavedNoticeShown = true;
      void loadUpdateStatus();
    } catch (error) {
      if (await leaveWhenForbidden(error)) {
        return;
      }
      showProblem(error);
    } finally {
      isSaving = false;
    }
  }

  function showProblem(error: unknown) {
    if (!(error instanceof AuthRequestError)) {
      formProblem = messages.accountPages.unexpectedAnswer;
      return;
    }
    if (error.code === "invalid_fields" && Object.keys(error.fields).length > 0) {
      fieldErrors = error.fields;
      // An error under no field on this page, such as an unknown setting, still shows.
      const pageFieldKeys: string[] = Object.values(instanceSettingWireKeys);
      const otherErrors = Object.entries(error.fields)
        .filter(([key]) => !pageFieldKeys.includes(key))
        .map(([, fieldError]) => fieldError.message);
      formProblem = otherErrors.length > 0 ? otherErrors.join(" ") : null;
    } else {
      formProblem = error.message;
    }
  }

  function changed() {
    isSavedNoticeShown = false;
  }
</script>

<svelte:head>
  <title>{labels.instance} | {labels.title} | {messages.appName}</title>
</svelte:head>

{#if session.isAdmin}
  <div class="grid gap-6">
    <section
      class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
      aria-labelledby="instance-heading"
    >
      <h2 id="instance-heading" class="text-lg font-semibold tracking-tight">{labels.instance}</h2>
      <p class="mt-1 text-sm text-muted-foreground">{labels.instanceDescription}</p>

      {#if loadState === "ready"}
        <form class="mt-6 grid gap-6" onsubmit={save} novalidate>
          {#if formProblem}
            <FormProblem lines={[formProblem]} />
          {/if}

          <SettingSwitch
            id="sign-up-open"
            settingKey={instanceSettingWireKeys.isSignUpOpen}
            label={labels.signUpOpenLabel}
            hint={labels.signUpOpenHint}
            error={fieldErrors[instanceSettingWireKeys.isSignUpOpen]?.message}
            bind:isOn={isSignUpOpen}
            onChange={changed}
            isDisabled={isSaving}
          />
          <SettingSwitch
            id="invitations-create-accounts"
            settingKey={instanceSettingWireKeys.canInvitationsCreateAccounts}
            label={labels.invitationsCreateAccountsLabel}
            hint={labels.invitationsCreateAccountsHint}
            error={fieldErrors[instanceSettingWireKeys.canInvitationsCreateAccounts]?.message}
            bind:isOn={canInvitationsCreateAccounts}
            onChange={changed}
            isDisabled={isSaving}
          />
          <SettingSwitch
            id="playground-open"
            settingKey={instanceSettingWireKeys.isPlaygroundOpen}
            label={labels.playgroundOpenLabel}
            hint={labels.playgroundOpenHint}
            error={fieldErrors[instanceSettingWireKeys.isPlaygroundOpen]?.message}
            bind:isOn={isPlaygroundOpen}
            onChange={changed}
            isDisabled={isSaving}
          />
          <NumberSettingField
            id="playground-table-cap"
            settingKey={instanceSettingWireKeys.playgroundTableCap}
            label={labels.playgroundTableCapLabel}
            hint={labels.playgroundTableCapHint}
            error={fieldErrors[instanceSettingWireKeys.playgroundTableCap]?.message}
            bind:text={tableCapText}
            onChange={changed}
            isDisabled={isSaving}
          />
          <SettingSwitch
            id="snapshot-expiry"
            settingKey={instanceSettingWireKeys.isSnapshotExpiryOn}
            label={labels.snapshotExpiryLabel}
            hint={labels.snapshotExpiryHint}
            error={fieldErrors[instanceSettingWireKeys.isSnapshotExpiryOn]?.message}
            bind:isOn={isSnapshotExpiryOn}
            onChange={changed}
            isDisabled={isSaving}
          />
          <SettingSwitch
            id="api-open"
            settingKey={instanceSettingWireKeys.isApiOpen}
            label={labels.apiOpenLabel}
            hint={labels.apiOpenHint}
            error={fieldErrors[instanceSettingWireKeys.isApiOpen]?.message}
            bind:isOn={isApiOpen}
            onChange={changed}
            isDisabled={isSaving}
          />
          <NumberSettingField
            id="api-requests-per-minute"
            settingKey={instanceSettingWireKeys.apiRequestsPerMinute}
            label={labels.apiRequestsPerMinuteLabel}
            hint={labels.apiRequestsPerMinuteHint}
            error={fieldErrors[instanceSettingWireKeys.apiRequestsPerMinute]?.message}
            bind:text={apiLimitText}
            onChange={changed}
            isDisabled={isSaving}
          />
          <SettingSwitch
            id="mcp-anonymous"
            settingKey={instanceSettingWireKeys.isMcpAnonymous}
            label={labels.mcpAnonymousLabel}
            hint={labels.mcpAnonymousHint}
            error={fieldErrors[instanceSettingWireKeys.isMcpAnonymous]?.message}
            bind:isOn={isMcpAnonymous}
            onChange={changed}
            isDisabled={isSaving}
          />

          <fieldset
            class="grid gap-2"
            aria-describedby={updateCheckErrorMessage ? "update-check-error" : undefined}
          >
            <legend class="mb-2 text-sm font-medium">{labels.updateCheckModeLabel}</legend>
            {#each updateCheckChoices as choice (choice.mode)}
              <div class="grid gap-0.5">
                <label class="flex cursor-pointer items-center gap-3 text-sm font-medium">
                  <input
                    type="radio"
                    name="update-check"
                    value={choice.mode}
                    class="size-4 shrink-0 accent-blueprint"
                    bind:group={updateCheck}
                    onchange={changed}
                    disabled={isSaving}
                    aria-describedby={`update-check-${choice.mode}-hint`}
                  />{choice.label}
                </label>
                <p
                  id={`update-check-${choice.mode}-hint`}
                  class="pl-7 text-xs text-muted-foreground"
                >
                  {choice.hint}
                </p>
              </div>
            {/each}
            {#if updateCheckErrorMessage}
              <p
                id="update-check-error"
                class="text-sm text-destructive"
                data-field-error={instanceSettingWireKeys.updateCheck}
              >
                {updateCheckErrorMessage}
              </p>
            {/if}
          </fieldset>
          <NumberSettingField
            id="audit-days"
            settingKey={instanceSettingWireKeys.auditDays}
            label={labels.auditDaysLabel}
            hint={labels.auditDaysHint}
            error={fieldErrors[instanceSettingWireKeys.auditDays]?.message}
            bind:text={auditDaysText}
            onChange={changed}
            isDisabled={isSaving}
          />

          <div class="flex items-center gap-3">
            <Button type="submit" disabled={isSaving || !hasChanges} aria-busy={isSaving}>
              {#if isSaving}
                <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.saving}
              {:else}
                {labels.save}
              {/if}
            </Button>
            <p class="text-sm text-muted-foreground" role="status" data-testid="settings-saved">
              {isSavedNoticeShown ? labels.saved : ""}
            </p>
          </div>
        </form>
      {:else if loadState === "failed"}
        <div class="mt-6 grid gap-3">
          <FormProblem lines={[labels.loadFailed]} />
          <div>
            <Button variant="outline" onclick={() => void loadSettings()}>{labels.tryAgain}</Button>
          </div>
        </div>
      {:else}
        <p class="mt-6 flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
        </p>
      {/if}
    </section>

    {#if loadState === "ready"}
      <EmailSection {emailState} />
      {#if loadSingleSignOnSection !== undefined}
        {#await loadSingleSignOnSection() then SingleSignOnSection}
          <SingleSignOnSection onForbidden={leaveToAccount} />
        {/await}
      {/if}
      {#if loadAssistantSection !== undefined}
        {#await loadAssistantSection() then AssistantSection}
          <AssistantSection onForbidden={leaveToAccount} />
        {/await}
      {/if}
    {/if}

    {#if loadState === "ready" && updateStatusState !== "loading"}
      <section
        class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
        aria-labelledby="updates-heading"
      >
        <h2 id="updates-heading" class="text-lg font-semibold tracking-tight">
          {labels.updatesHeading}
        </h2>
        <p class="mt-1 text-sm text-muted-foreground">{labels.updatesDescription}</p>
        <div class="mt-6">
          {#if updateStatusState === "ready" && updateStatus !== null}
            <UpdatesSection
              status={updateStatus}
              isChecking={isCheckingForUpdates}
              {checkProblem}
              onCheck={() => void checkForUpdates()}
            />
          {:else}
            <FormProblem lines={[labels.updateStatusLoadFailed]} />
          {/if}
        </div>
      </section>
    {/if}
  </div>
{/if}
