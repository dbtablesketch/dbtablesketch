<script lang="ts">
  // The account section (/settings/account), every signed-in user's own settings (AC-01.5 to
  // AC-01.8): the photo (AC-07, profile-photo-section.svelte), the profile (name and email; a new
  // email needs the current password, decision D8 of
  // the instance-settings-and-accounts plan), the password (this session stays, every other one
  // ends) and the session (Sign out, and Sign out everywhere after a confirmation, both ending on
  // /login) and Delete account (AC-02.1: a dialog that counts the diagrams and asks for the
  // password and the email typed out, ending on /login; the last admin sees why they cannot, AC-02.5).
  // While the server sends mails, the email says whether it is confirmed, with Send confirmation
  // (AC-06.1). The user comes from the settings layout's session, which each save updates. Field errors and
  // messages are the server's. While people can sign in at a provider, the account is connected to it and
  // disconnected here (TM-08.6), and an account without a password signs in there again where others
  // enter theirs (TM-08.9): what was typed is kept over the way there and back. The app at
  // /settings/account and the design preview both show it.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { onMount, tick, type Snippet } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import EmailConfirmation from "#lib/features/notifications/email-confirmation.svelte";
  import { serverEmailConfirmation } from "#lib/features/notifications/server-email-confirmation.ts";
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { providerSignInMessages, refusalSentence } from "#lib/i18n/provider-sign-in-messages.ts";
  import {
    AccountClient,
    type ProfileChanges,
    type ProviderSignOut,
  } from "#lib/server-api/account-client.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { photoOf } from "#lib/server-api/person-photo.ts";
  import { ProfilePhotoClient } from "#lib/server-api/profile-photo-client.ts";
  import { ProviderClient } from "#lib/server-api/provider-client.ts";
  import { AuthRequestError, type FieldError } from "#lib/server-api/server-api-request.ts";
  import { UsersClient } from "#lib/server-api/users-client.ts";

  import { AccountDraftKeeper, type AskedFor } from "./account-draft.ts";
  import AccountFormField from "./account-form-field.svelte";
  import { AccountProviderState } from "./account-provider-state.svelte.ts";
  import DeleteAccountDialog from "./delete-account-dialog.svelte";
  import FormProblem from "./form-problem.svelte";
  import ProfilePhotoSection from "./profile-photo-section.svelte";
  import ProviderConnection from "./provider-connection.svelte";
  import SignInAgain from "./sign-in-again.svelte";

  type Props = {
    /** The code the way back from the provider came with, or null. */
    refusalCode: string | null;
    /** This page's address, where the provider leads back to. */
    ownAddress: string;
    /** Opens the provider's address in place of the page. */
    leaveTo: (address: string) => void;
    /** The person signed out here, or their account is gone. */
    onSignedOut: (providerSignOut: ProviderSignOut | null) => Promise<void> | void;
    /** The session ended while the page was open. */
    onSessionEnded: () => Promise<void> | void;
    /** The design preview's answers in place of a server's. */
    fetchFunction?: typeof fetch;
    /** Where the photo with an id is; the design preview has its own. */
    addressOfPhoto?: (avatarId: string | null | undefined) => string | null;
    /** What a server has besides, above the session: the person's own AI key (AI-13.1). */
    ownKeySection?: Snippet;
  };

  let {
    refusalCode,
    ownAddress,
    leaveTo,
    onSignedOut,
    onSessionEnded,
    fetchFunction,
    addressOfPhoto = (avatarId) => photoOf(avatarId).photoAddress ?? null,
    ownKeySection,
  }: Props = $props();

  const labels = messages.settingsPages;
  const accountLabels = messages.accountPages;
  const session = useSettingsSession();
  const providerLabels = providerSignInMessages.account;
  // The page never gets another one.
  // svelte-ignore state_referenced_locally
  const requestFetch = fetchFunction;
  const accountClient = new AccountClient(accountLabels, requestFetch);
  const authClient = new AuthClient(accountLabels, requestFetch);
  const providerClient = new ProviderClient(accountLabels, requestFetch);
  const photoClient = new ProfilePhotoClient(accountLabels, requestFetch);
  const confirmationState = serverEmailConfirmation();

  const providerState = new AccountProviderState(
    {
      readAccount: () => accountClient.readAccount(),
      readPublicInstance: () => authClient.publicInstance(),
      connect: (currentPassword) => providerClient.connect(currentPassword),
      signInAgain: () => providerClient.signInAgain(ownAddress),
      disconnect: (currentPassword) => providerClient.disconnect(currentPassword),
      leaveTo: (address) => leaveTo(address),
      onSignedOut: () => void onSessionEnded(),
    },
    accountLabels,
  );
  const providerName = $derived(
    providerState.providerName ?? providerSignInMessages.unnamedProvider,
  );
  const hasPassword = $derived(providerState.hasPassword);

  // What was typed before the way to the provider, when that led here.
  const draftKeeper = new AccountDraftKeeper();
  const draft = draftKeeper.take(session.user?.id ?? "");
  // svelte-ignore state_referenced_locally
  const isBackFromProvider = draft !== null && refusalCode === null;
  let isRefusalShown = $state(true);
  const refusal = $derived(
    isRefusalShown
      ? refusalSentence(
          providerSignInMessages.accountRefusals,
          refusalCode,
          providerState.providerName,
        )
      : null,
  );

  /** A form's problem: its errors by the API's field name, or lines under no field. */
  type FormErrors = {
    fields: Record<string, FieldError>;
    problem: string[] | null;
    /** The account has no password, and the last sign-in at the provider is too long ago (TM-08.9). */
    isSignInAgainNeeded?: boolean;
  };

  const noErrors: FormErrors = { fields: {}, problem: null };

  // The profile form, filled from the signed-in user (the layout shows this page only then).
  let name = $state(draft?.name ?? session.user?.name ?? "");
  let email = $state(draft?.email ?? session.user?.email ?? "");
  let profileCurrentPassword = $state("");
  let isSavingProfile = $state(false);
  let isProfileSavedNoticeShown = $state(false);
  let isProfileKeptNoticeShown = $state(isBackFromProvider && draft?.askedFor === "email");
  let profileErrors = $state<FormErrors>(noErrors);
  let nameInput = $state<HTMLInputElement | null>(null);
  let emailInput = $state<HTMLInputElement | null>(null);
  let profileCurrentPasswordInput = $state<HTMLInputElement | null>(null);

  // The password form.
  let currentPassword = $state("");
  let newPassword = $state("");
  let isChangingPassword = $state(false);
  let passwordNotice = $state(
    isBackFromProvider && draft?.askedFor === "password" ? providerLabels.passwordAgain : "",
  );
  let passwordErrors = $state<FormErrors>(noErrors);
  let currentPasswordInput = $state<HTMLInputElement | null>(null);
  let newPasswordInput = $state<HTMLInputElement | null>(null);

  // The session section.
  let isSigningOut = $state(false);
  let isSignOutEverywhereDialogOpen = $state(false);
  let sessionProblem = $state<string[] | null>(null);

  // The delete account section.
  let isDeleteAccountDialogOpen = $state(isBackFromProvider && draft?.askedFor === "delete");
  let deleteConfirmation = $state(
    isBackFromProvider && draft?.askedFor === "delete" ? draft.deleteConfirmation : "",
  );
  /** Whether an admin is the last one, who cannot go (SV-10.4); null until the server says it. */
  let isLastAdmin = $state<boolean | null>(session.isAdmin ? null : false);

  onMount(() => {
    void providerState.load();
    if (isBackFromProvider && draft?.askedFor === "email") {
      emailInput?.focus();
    } else if (isBackFromProvider && draft?.askedFor === "password") {
      newPasswordInput?.focus();
    }
    if (session.isEmailOn) {
      void confirmationState.load();
    }
    if (session.isAdmin) {
      void readLastAdmin();
    }
  });

  async function readLastAdmin() {
    try {
      const { lastAdminId } = await new UsersClient(accountLabels, requestFetch).readPage(
        session.user?.email ?? "",
        null,
      );
      isLastAdmin = lastAdminId !== null && lastAdminId === session.user?.id;
    } catch {
      // The server judges the deletion too.
      isLastAdmin = false;
    }
  }

  /** The server asks for the password only for another address, not for a change of case (D8). */
  const isEmailChangeNeedingPassword = $derived(
    session.user !== null && lowercaseAscii(email.trim()) !== lowercaseAscii(session.user.email),
  );
  /** Only the profile fields that differ from the stored ones, which is what Save sends. */
  const profileChanges = $derived.by(() => {
    const changes: ProfileChanges = {};
    const storedUser = session.user;
    if (storedUser === null) {
      return changes;
    }
    if (name !== storedUser.name) {
      changes.name = name;
    }
    if (email.trim() !== storedUser.email) {
      changes.email = email;
    }
    if (isEmailChangeNeedingPassword && hasPassword) {
      changes.currentPassword = profileCurrentPassword;
    }
    return changes;
  });
  const hasProfileChanges = $derived(
    profileChanges.name !== undefined || profileChanges.email !== undefined,
  );

  /** As the server compares emails: ASCII letters without case, every other character as is. */
  function lowercaseAscii(text: string): string {
    return text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  }

  async function savePhoto(photo: Blob) {
    await changePhoto(() => photoClient.savePhoto(photo));
  }

  async function removePhoto() {
    await changePhoto(async () => {
      await photoClient.removePhoto();
      return null;
    });
  }

  /** The session has the new photo, so the account menu shows it too. The section says a failure. */
  async function changePhoto(request: () => Promise<string | null>) {
    let avatarId: string | null;
    try {
      avatarId = await request();
    } catch (error) {
      await leaveWhenSignedOut(error);
      const imageError = error instanceof AuthRequestError ? error.fields.image : undefined;
      throw imageError === undefined ? error : new Error(imageError.message, { cause: error });
    }
    if (session.user !== null) {
      session.user = { ...session.user, avatar_id: avatarId };
    }
  }

  async function saveProfile(event: SubmitEvent) {
    event.preventDefault();
    if (isSavingProfile || !hasProfileChanges) {
      return;
    }
    isSavingProfile = true;
    isRefusalShown = false;
    isProfileSavedNoticeShown = false;
    isProfileKeptNoticeShown = false;
    profileErrors = noErrors;
    try {
      const savedUser = await accountClient.updateProfile(profileChanges);
      session.user = savedUser;
      confirmationState.follow(savedUser);
      name = savedUser.name;
      email = savedUser.email;
      profileCurrentPassword = "";
      isProfileSavedNoticeShown = true;
    } catch (error) {
      if (await leaveWhenSignedOut(error)) {
        return;
      }
      // Enabled again before the first refused field takes focus.
      isSavingProfile = false;
      profileErrors = formErrorsOf(error);
      await tick();
      firstInputWithError(profileErrors, [
        ["name", nameInput],
        ["email", emailInput],
        ["current_password", profileCurrentPasswordInput],
      ])?.focus();
    } finally {
      isSavingProfile = false;
    }
  }

  async function changePassword(event: SubmitEvent) {
    event.preventDefault();
    if (isChangingPassword) {
      return;
    }
    isChangingPassword = true;
    isRefusalShown = false;
    passwordNotice = "";
    passwordErrors = noErrors;
    try {
      const isFirstPassword = !hasPassword;
      await accountClient.changePassword(
        isFirstPassword ? { newPassword } : { currentPassword, newPassword },
      );
      currentPassword = "";
      newPassword = "";
      passwordNotice = isFirstPassword ? providerLabels.passwordSet : labels.passwordChanged;
      if (isFirstPassword) {
        // The other forms ask for it from now on.
        void providerState.load();
      }
    } catch (error) {
      if (await leaveWhenSignedOut(error)) {
        return;
      }
      // Enabled again before the first refused field takes focus.
      isChangingPassword = false;
      passwordErrors = formErrorsOf(error);
      await tick();
      firstInputWithError(passwordErrors, [
        ["current_password", currentPasswordInput],
        ["new_password", newPasswordInput],
      ])?.focus();
    } finally {
      isChangingPassword = false;
    }
  }

  async function signOut() {
    await endSessions(() => accountClient.signOut());
  }

  async function signOutEverywhere() {
    await endSessions(() => accountClient.signOutEverywhere());
  }

  /** Ends this session (or every one) and opens /login (AC-01.8); a failure shows its message. */
  async function endSessions(signOutRequest: () => Promise<ProviderSignOut | null | void>) {
    if (isSigningOut) {
      return;
    }
    isSigningOut = true;
    sessionProblem = null;
    let providerSignOut: ProviderSignOut | null = null;
    try {
      providerSignOut = (await signOutRequest()) ?? null;
    } catch (error) {
      // A session that already ended is signed out all the same.
      if (!(error instanceof AuthRequestError && error.status === 401)) {
        isSigningOut = false;
        isSignOutEverywhereDialogOpen = false;
        sessionProblem = [error instanceof Error ? error.message : accountLabels.unexpectedAnswer];
        return;
      }
    }
    isSignOutEverywhereDialogOpen = false;
    await onSignedOut(providerSignOut);
  }

  /** The account is gone and its cookie cleared: /login, as after signing out (AC-02.1). */
  async function leaveAfterDeletion() {
    isDeleteAccountDialogOpen = false;
    await onSignedOut(null);
  }

  /** Keeps what is typed for when the provider leads back here; never a password. */
  function keepDraft(askedFor: AskedFor) {
    draftKeeper.keep({
      userId: session.user?.id ?? "",
      askedFor,
      name,
      email,
      deleteConfirmation: askedFor === "delete" ? deleteConfirmation : "",
    });
  }

  /** Leads through signing in at the provider again, back to what was asked for (TM-08.9). */
  async function signInAgain(askedFor: AskedFor) {
    isRefusalShown = false;
    await providerState.signInAgain(() => keepDraft(askedFor));
  }

  /** The session ended while the page was open: /login, then back here (SV-04.14). */
  async function leaveWhenSignedOut(error: unknown): Promise<boolean> {
    if (!(error instanceof AuthRequestError && error.status === 401)) {
      return false;
    }
    await onSessionEnded();
    return true;
  }

  /** Where the server's answer shows: under its fields, or above the form. */
  function formErrorsOf(error: unknown): FormErrors {
    if (!(error instanceof AuthRequestError)) {
      return { fields: {}, problem: [accountLabels.unexpectedAnswer] };
    }
    const hasFieldErrors = Object.keys(error.fields).length > 0;
    if ((error.code === "invalid_fields" || error.code === "wrong_password") && hasFieldErrors) {
      return { fields: error.fields, problem: null };
    }
    if (error.code === "wrong_password") {
      return { fields: { current_password: errorAsField(error) }, problem: null };
    }
    if (error.code === "sign_in_again") {
      return { fields: {}, problem: null, isSignInAgainNeeded: true };
    }
    if (error.code === "email_taken") {
      return { fields: { email: errorAsField(error) }, problem: null };
    }
    if (error.code === "too_many_sign_ins" && error.retryAfterSeconds !== null) {
      return {
        fields: {},
        problem: [error.message, accountLabels.signInAgainIn(error.retryAfterSeconds)],
      };
    }
    return { fields: {}, problem: [error.message] };
  }

  function errorAsField(error: AuthRequestError): FieldError {
    return { code: error.code, message: error.message };
  }

  /** The first input in the form's order whose value the server refused. */
  function firstInputWithError(
    errors: FormErrors,
    inputsInOrder: Array<[string, HTMLInputElement | null]>,
  ): HTMLInputElement | null {
    return inputsInOrder.find(([fieldName]) => errors.fields[fieldName])?.[1] ?? null;
  }

  function profileEdited() {
    isProfileSavedNoticeShown = false;
    isProfileKeptNoticeShown = false;
  }

  function passwordEdited() {
    passwordNotice = "";
  }
</script>

{#snippet signInAgainStep(formErrors: FormErrors, askedFor: AskedFor)}
  {#if formErrors.isSignInAgainNeeded}
    {#if providerState.problem}
      <FormProblem lines={providerState.problem} />
    {/if}
    <SignInAgain
      {providerName}
      isBusy={providerState.isBusy}
      onSignInAgain={() => void signInAgain(askedFor)}
    />
  {/if}
{/snippet}

<svelte:head>
  <title>{labels.account} | {labels.title} | {messages.appName}</title>
</svelte:head>

<div class="grid grid-cols-[minmax(0,1fr)] gap-6">
  {#if refusal !== null}
    <FormProblem lines={[refusal]} />
  {/if}
  <ProfilePhotoSection
    name={session.user?.name ?? ""}
    photoAddress={addressOfPhoto(session.user?.avatar_id)}
    onSave={savePhoto}
    onRemove={removePhoto}
  />
  <section class="rounded-lg border bg-card p-5 shadow-xs sm:p-6" aria-labelledby="profile-heading">
    <h2 id="profile-heading" class="text-lg font-semibold tracking-tight">{labels.profile}</h2>
    <p class="mt-1 text-sm text-muted-foreground">{labels.profileDescription}</p>
    <form
      class="mt-6 grid max-w-md gap-4"
      onsubmit={saveProfile}
      oninput={profileEdited}
      novalidate
    >
      {#if profileErrors.problem}
        <FormProblem lines={profileErrors.problem} />
      {/if}
      {@render signInAgainStep(profileErrors, "email")}
      <AccountFormField
        id="name"
        label={labels.nameLabel}
        autocomplete="name"
        bind:value={name}
        bind:input={nameInput}
        error={profileErrors.fields.name?.message}
        isDisabled={isSavingProfile}
      />
      <AccountFormField
        id="email"
        type="email"
        label={labels.emailLabel}
        autocomplete="email"
        bind:value={email}
        bind:input={emailInput}
        error={profileErrors.fields.email?.message}
        isDisabled={isSavingProfile}
      />
      {#if session.isEmailOn}
        <EmailConfirmation {confirmationState} isConfirmedShown />
      {/if}
      {#if isEmailChangeNeedingPassword && !hasPassword}
        <p class="text-xs wrap-anywhere text-muted-foreground" data-testid="email-change-hint">
          {providerLabels.emailChangeHint(providerName)}
        </p>
      {:else if isEmailChangeNeedingPassword}
        <AccountFormField
          id="profile-current-password"
          type="password"
          label={labels.currentPasswordLabel}
          autocomplete="current-password"
          hint={labels.emailChangeHint}
          bind:value={profileCurrentPassword}
          bind:input={profileCurrentPasswordInput}
          error={profileErrors.fields.current_password?.message}
          isDisabled={isSavingProfile}
        />
      {/if}
      <div class="flex items-center gap-3">
        <Button
          type="submit"
          disabled={isSavingProfile || !hasProfileChanges}
          aria-busy={isSavingProfile}
        >
          {#if isSavingProfile}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.saving}
          {:else}
            {labels.save}
          {/if}
        </Button>
        <p class="text-sm text-muted-foreground" role="status" data-testid="profile-saved">
          {#if isProfileSavedNoticeShown}
            {labels.profileSaved}
          {:else if isProfileKeptNoticeShown}
            {providerLabels.changesKept}
          {/if}
        </p>
      </div>
    </form>
  </section>

  <!-- A password nobody could sign in with is not offered (TM-08.8). -->
  {#if hasPassword || providerState.isPasswordSignInOn || session.isAdmin}
    <section
      class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
      aria-labelledby="password-heading"
    >
      <h2 id="password-heading" class="text-lg font-semibold tracking-tight">{labels.password}</h2>
      <p class="mt-1 text-sm wrap-anywhere text-muted-foreground">
        {hasPassword
          ? labels.passwordDescription
          : providerLabels.noPasswordDescription(providerName)}
      </p>
      <form
        class="mt-6 grid max-w-md gap-4"
        onsubmit={changePassword}
        oninput={passwordEdited}
        novalidate
      >
        {#if passwordErrors.problem}
          <FormProblem lines={passwordErrors.problem} />
        {/if}
        {@render signInAgainStep(passwordErrors, "password")}
        {#if hasPassword}
          <AccountFormField
            id="current-password"
            type="password"
            label={labels.currentPasswordLabel}
            autocomplete="current-password"
            bind:value={currentPassword}
            bind:input={currentPasswordInput}
            error={passwordErrors.fields.current_password?.message}
            isDisabled={isChangingPassword}
          />
        {/if}
        <AccountFormField
          id="new-password"
          type="password"
          label={labels.newPasswordLabel}
          autocomplete="new-password"
          hint={accountLabels.newPasswordHint}
          bind:value={newPassword}
          bind:input={newPasswordInput}
          error={passwordErrors.fields.new_password?.message}
          isDisabled={isChangingPassword}
        />
        <div class="grid gap-3">
          <div>
            <Button type="submit" disabled={isChangingPassword} aria-busy={isChangingPassword}>
              {#if isChangingPassword}
                <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{hasPassword
                  ? labels.changingPassword
                  : providerLabels.settingPassword}
              {:else}
                {hasPassword ? labels.changePassword : providerLabels.setPassword}
              {/if}
            </Button>
          </div>
          <p class="text-sm text-muted-foreground" role="status" data-testid="password-changed">
            {passwordNotice}
          </p>
        </div>
      </form>
    </section>
  {/if}

  <ProviderConnection
    {providerState}
    isInstanceAdmin={session.isAdmin}
    hasJustConnected={isBackFromProvider && draft?.askedFor === "connect"}
    onStart={() => (isRefusalShown = false)}
    onLeave={() => keepDraft("connect")}
  />

  {@render ownKeySection?.()}

  <section class="rounded-lg border bg-card p-5 shadow-xs sm:p-6" aria-labelledby="session-heading">
    <h2 id="session-heading" class="text-lg font-semibold tracking-tight">{labels.session}</h2>
    <p class="mt-1 text-sm text-muted-foreground">{labels.sessionDescription}</p>
    <div class="mt-6 grid gap-3">
      {#if sessionProblem}
        <FormProblem lines={sessionProblem} />
      {/if}
      <div class="flex flex-wrap gap-3">
        <Button
          variant="outline"
          disabled={isSigningOut}
          aria-busy={isSigningOut}
          onclick={() => void signOut()}>{labels.signOut}</Button
        >
        <Button
          variant="destructive"
          disabled={isSigningOut}
          onclick={() => (isSignOutEverywhereDialogOpen = true)}>{labels.signOutEverywhere}</Button
        >
      </div>
    </div>
  </section>

  <section
    class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
    aria-labelledby="delete-account-heading"
  >
    <h2 id="delete-account-heading" class="text-lg font-semibold tracking-tight">
      {labels.deleteAccount}
    </h2>
    {#if isLastAdmin === true}
      <p class="mt-1 text-sm text-muted-foreground" data-testid="admin-cannot-delete-account">
        {labels.adminCannotDeleteAccount}
      </p>
    {:else if isLastAdmin === false}
      <p class="mt-1 text-sm text-muted-foreground">{labels.deleteAccountDescription}</p>
      <div class="mt-6">
        <Button
          variant="outline"
          class="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onclick={() => (isDeleteAccountDialogOpen = true)}>{labels.deleteAccount}</Button
        >
      </div>
    {/if}
  </section>
</div>

{#if isLastAdmin === false}
  <DeleteAccountDialog
    isOpen={isDeleteAccountDialogOpen}
    email={session.user?.email ?? ""}
    {hasPassword}
    {providerName}
    {fetchFunction}
    isSigningInAgain={providerState.isBusy}
    signInAgainProblem={providerState.problem}
    bind:confirmation={deleteConfirmation}
    onSignInAgain={() => void signInAgain("delete")}
    onOpenChange={(isOpen) => (isDeleteAccountDialogOpen = isOpen)}
    onDeleted={leaveAfterDeletion}
  />
{/if}

<Dialog.Root bind:open={isSignOutEverywhereDialogOpen}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{labels.signOutEverywhereTitle}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.signOutEverywhereDescription}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props}>{labels.cancel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button
        variant="destructive"
        disabled={isSigningOut}
        aria-busy={isSigningOut}
        onclick={() => void signOutEverywhere()}
      >
        {#if isSigningOut}
          <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.signingOut}
        {:else}
          {labels.signOutEverywhere}
        {/if}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
