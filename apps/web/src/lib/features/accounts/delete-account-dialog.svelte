<script lang="ts">
  // Confirms deleting the signed-in account on /settings/account (AC-02.1): it says how many
  // diagrams go with it (the length of `GET /api/diagrams`, decision D3 of the delete-account
  // plan) and which teams (TM-01.9), asks for the password and the email typed out, and keeps Delete disabled until the
  // typed email matches after trimming and without case, as the server compares it (D5). A wrong
  // password shows under its input; any other refusal above the form. Cancel clears the inputs.
  // An account without a password signs in at the provider again instead (TM-08.9), once the server asks.
  // While a team with other members would have no owner, it names the team and cannot delete.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import { isEmailTypedOut } from "#lib/features/accounts/email-typed-out.ts";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { readTeamsOfAccount, type TeamsOfAccount } from "#lib/features/teams/teams-of-account.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { providerSignInMessages } from "#lib/i18n/provider-sign-in-messages.ts";
  import { AccountClient } from "#lib/server-api/account-client.ts";
  import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
  import { TeamsClient } from "#lib/server-api/teams-client.ts";

  import SignInAgain from "./sign-in-again.svelte";

  type Props = {
    isOpen: boolean;
    /** The signed-in user's email, which the confirmation must match. */
    email: string;
    hasPassword: boolean;
    /** What the provider is called, for an account without a password. */
    providerName: string;
    /** The email typed out, which is kept over signing in again. */
    confirmation: string;
    isSigningInAgain: boolean;
    /** Why the way to the provider did not start. */
    signInAgainProblem: string[] | null;
    onSignInAgain: () => void;
    /** The design preview's answers in place of a server's. */
    fetchFunction?: typeof fetch;
    onOpenChange: (isOpen: boolean) => void;
    /** Called once the server deleted the account and cleared the cookie. */
    onDeleted: () => Promise<void> | void;
  };

  let {
    isOpen,
    email,
    hasPassword,
    providerName,
    confirmation = $bindable(),
    isSigningInAgain,
    signInAgainProblem,
    onSignInAgain,
    fetchFunction,
    onOpenChange,
    onDeleted,
  }: Props = $props();

  const labels = messages.settingsPages;
  const accountLabels = messages.accountPages;
  // The dialog never gets another one.
  // svelte-ignore state_referenced_locally
  const requestFetch = fetchFunction;
  const accountClient = new AccountClient(accountLabels, requestFetch);
  const teamsClient = new TeamsClient(accountLabels, requestFetch);
  const noTeams: TeamsOfAccount = { deletedTeamNames: [], ownerlessTeamNames: [] };

  /** How many diagrams go with the account; null while counting or when the count failed. */
  let diagramCount = $state<number | null>(null);
  let isCountingDiagrams = $state(false);
  /** The teams the deletion is about; none when they could not be read, and the server decides. */
  let teamsOfAccount = $state.raw<TeamsOfAccount>(noTeams);
  let password = $state("");
  let isDeleting = $state(false);
  let passwordError = $state<string | null>(null);
  let problem = $state<string[] | null>(null);
  let isSignInAgainNeeded = $state(false);
  let passwordInput = $state<HTMLInputElement | null>(null);

  const canDelete = $derived(
    isEmailTypedOut(confirmation, email) &&
      (!hasPassword || password !== "") &&
      !isCountingDiagrams &&
      !isDeleting &&
      teamsOfAccount.ownerlessTeamNames.length === 0,
  );
  const warning = $derived(
    diagramCount === null
      ? labels.deleteAccountWarningWithoutCount
      : labels.deleteAccountWarning(diagramCount),
  );

  // Reads what goes with the account each time the dialog opens, so it is never stale.
  $effect(() => {
    if (isOpen) {
      void readWhatGoes();
    }
  });

  async function readWhatGoes() {
    isCountingDiagrams = true;
    // Without a count the warning speaks of every diagram.
    [diagramCount, teamsOfAccount] = await Promise.all([
      accountClient.countDiagrams().catch(() => null),
      readTeamsOfAccount(teamsClient).catch(() => noTeams),
    ]);
    isCountingDiagrams = false;
  }

  function clearForm() {
    password = "";
    confirmation = "";
    passwordError = null;
    problem = null;
    isSignInAgainNeeded = false;
  }

  function changeOpen(isOpenNow: boolean) {
    if (!isOpenNow) {
      if (isDeleting) {
        return;
      }
      clearForm();
    }
    onOpenChange(isOpenNow);
  }

  async function deleteAccount(event: SubmitEvent) {
    event.preventDefault();
    if (!canDelete) {
      return;
    }
    isDeleting = true;
    passwordError = null;
    problem = null;
    isSignInAgainNeeded = false;
    try {
      await accountClient.deleteAccount(
        hasPassword ? { password, confirmation } : { confirmation },
      );
    } catch (error) {
      isDeleting = false;
      showRefusal(error);
      if (error instanceof AuthRequestError && error.code === "last_owner") {
        // A team got other members meanwhile: its name shows now.
        await readWhatGoes();
      }
      if (passwordError !== null) {
        await tick();
        passwordInput?.focus();
      }
      return;
    }
    clearForm();
    await onDeleted();
    isDeleting = false;
  }

  /** Where the server's refusal shows: a wrong password under its input, the rest above. */
  function showRefusal(error: unknown) {
    if (!(error instanceof AuthRequestError)) {
      problem = [accountLabels.unexpectedAnswer];
      return;
    }
    if (error.code === "wrong_password") {
      passwordError = error.fields.current_password?.message ?? error.message;
      return;
    }
    if (error.code === "sign_in_again") {
      isSignInAgainNeeded = true;
      return;
    }
    if (error.code === "too_many_sign_ins" && error.retryAfterSeconds !== null) {
      problem = [error.message, accountLabels.signInAgainIn(error.retryAfterSeconds)];
      return;
    }
    problem = [error.message];
  }
</script>

<Dialog.Root open={isOpen} onOpenChange={changeOpen}>
  <Dialog.Content>
    <form class="grid gap-4" onsubmit={deleteAccount} novalidate>
      <Dialog.Header>
        <Dialog.Title>{labels.deleteAccountTitle}</Dialog.Title>
        <Dialog.Description
          class="text-sm text-muted-foreground"
          aria-live="polite"
          data-testid="delete-account-warning"
        >
          {isCountingDiagrams ? labels.countingDiagrams : warning}
        </Dialog.Description>
      </Dialog.Header>
      {#if teamsOfAccount.deletedTeamNames.length > 0}
        <p class="text-sm break-words" data-testid="teams-deleted-with-account">
          {labels.teamsDeletedWithAccount(teamsOfAccount.deletedTeamNames.join(", "))}
        </p>
      {/if}
      {#if teamsOfAccount.ownerlessTeamNames.length > 0}
        <FormProblem
          lines={[labels.teamsNeedingOwner(teamsOfAccount.ownerlessTeamNames.join(", "))]}
        />
      {:else if problem}
        <FormProblem lines={problem} />
      {/if}
      {#if isSignInAgainNeeded}
        {#if signInAgainProblem}
          <FormProblem lines={signInAgainProblem} />
        {/if}
        <SignInAgain {providerName} isBusy={isSigningInAgain} {onSignInAgain} />
      {:else if !hasPassword}
        <p class="text-sm wrap-anywhere text-muted-foreground">
          {providerSignInMessages.account.deleteHint(providerName)}
        </p>
      {/if}
      {#if hasPassword}
        <AccountFormField
          id="delete-account-password"
          type="password"
          label={labels.deletePasswordLabel}
          autocomplete="current-password"
          bind:value={password}
          bind:input={passwordInput}
          error={passwordError}
          isDisabled={isDeleting}
        />
      {/if}
      <AccountFormField
        id="delete-account-confirmation"
        label={labels.deleteConfirmationLabel}
        autocomplete="off"
        hint={labels.deleteConfirmationHint(email)}
        bind:value={confirmation}
        isDisabled={isDeleting}
      />
      <Dialog.Footer>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" disabled={isDeleting} {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" variant="destructive" disabled={!canDelete} aria-busy={isDeleting}>
          {#if isDeleting}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.deletingAccount}
          {:else}
            {labels.deleteAccount}
          {/if}
        </Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
