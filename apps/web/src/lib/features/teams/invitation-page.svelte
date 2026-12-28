<script lang="ts">
  // The invitation page (TM-01.3 to TM-01.5): what the invitation is about, then what the person can
  // do with it. Signed out: Sign in or Create account; signed in with the invited email: Join; with
  // another one: Sign out. An invitation to one diagram has Open the diagram in place of Join (TM-06.2),
  // and names no team. While people can sign in at a provider, Continue with <name> takes the invitation
  // along (TM-08.5), and with passwords off it is the only way but for admins (TM-08.8). One to the instance (SV-10.2) has only Create account, which uses it up. The app at /invite and the design preview both show it.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import AccountPageFrame from "#lib/features/accounts/account-page-frame.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import ProviderButton from "#lib/features/accounts/provider-button.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import { providerSignInMessages } from "#lib/i18n/provider-sign-in-messages.ts";

  import type { InvitationState } from "./invitation-state.svelte.ts";

  type Props = {
    invitationState: InvitationState;
    /** The sign-in page, which leads back here. */
    signInHref: string;
    /** Where the person goes from a link that opens nothing. */
    appHref: string;
  };

  let { invitationState, signInHref, appHref }: Props = $props();

  const labels = messages.invitationPage;
  const accountLabels = messages.accountPages;
  const diagramLabels = peopleMessages.diagramInvitation;

  const view = $derived(invitationState.view);
  const invitation = $derived("invitation" in view ? view.invitation : null);
  const isBusy = $derived(invitationState.runningAction !== null);
  const providerName = $derived(invitationState.signInWays.providerName);
  const isPasswordSignInOn = $derived(invitationState.signInWays.isPasswordSignInOn);
  /** What somebody who is signed out can do. */
  const signedOutText = $derived.by(() => {
    if (!isPasswordSignInOn) {
      return providerName === null
        ? providerSignInMessages.providerNotWorking
        : providerSignInMessages.invitation.continueWithInvitedEmail(providerName);
    }
    if (invitation?.kind === "instance") {
      return labels.createInvitedAccount;
    }
    return invitation?.canCreateAccount ? labels.signInOrCreate : labels.signInOnly;
  });
  const isCreatingAccount = $derived(invitationState.runningAction === "create-account");

  let hasChosenCreateAccount = $state(false);
  const isFormOpen = $derived(
    hasChosenCreateAccount && view.kind === "signed-out" && view.invitation.canCreateAccount,
  );
  let name = $state("");
  let password = $state("");

  let nameInput = $state<HTMLInputElement | null>(null);
  let emailInput = $state<HTMLInputElement | null>(null);
  let passwordInput = $state<HTMLInputElement | null>(null);
  /** What the page is about now, which takes focus when the pressed button is gone. */
  let currentStep = $state<HTMLElement | null>(null);

  /** The page's words for what the invitation is to. */
  const texts = $derived.by(() => {
    if (invitation === null) {
      return null;
    }
    const { inviterName } = invitation;
    if (invitation.kind === "diagram") {
      const { diagramName, level } = invitation;
      return {
        title: diagramLabels.title(diagramName),
        description: diagramLabels.invitedBy(inviterName, diagramName),
        target: { label: diagramLabels.diagram, value: diagramName },
        right: { label: diagramLabels.level, value: peopleMessages.manageAccess.levels[level] },
        accept: diagramLabels.open,
        accepting: diagramLabels.opening,
      };
    }
    if (invitation.kind === "instance") {
      return {
        title: labels.instanceTitle(inviterName, messages.appName),
        description: labels.instanceDescription,
      };
    }
    const { teamName, role } = invitation;
    return {
      title: labels.joinTeam(teamName),
      description: labels.invitedBy(inviterName, teamName),
      target: { label: labels.team, value: teamName },
      right: { label: labels.role, value: labels.roleNames[role] },
      accept: labels.join,
      accepting: labels.joining,
    };
  });
  const details = $derived(
    invitation === null || texts === null
      ? []
      : [
          texts.target,
          { label: labels.inviter, value: invitation.inviterName },
          texts.right,
          { label: labels.email, value: invitation.email },
        ].filter((detail) => detail !== undefined),
  );

  /** Runs an action; when it leads to another step, focus goes there. */
  async function runAndFollow(action: () => Promise<void>) {
    const kindBefore = view.kind;
    await action();
    await tick();
    if (view.kind !== kindBefore) {
      currentStep?.focus();
    }
  }

  async function openForm() {
    hasChosenCreateAccount = true;
    await tick();
    nameInput?.focus();
  }

  async function closeForm() {
    hasChosenCreateAccount = false;
    password = "";
    invitationState.clearProblems();
    await tick();
    currentStep?.focus();
  }

  async function submitForm(event: SubmitEvent) {
    event.preventDefault();
    await runAndFollow(() => invitationState.createAccount({ name, password }));
    if (view.kind !== "signed-out") {
      hasChosenCreateAccount = false;
      password = "";
    } else if (!isFormOpen) {
      // Creating accounts was closed meanwhile.
      currentStep?.focus();
    } else if (invitationState.fieldErrors.name) {
      nameInput?.focus();
    } else if (invitationState.fieldErrors.email) {
      emailInput?.focus();
    } else if (invitationState.fieldErrors.password) {
      passwordInput?.focus();
    }
  }
</script>

{#snippet notNowButton()}
  <Button variant="ghost" class="w-full" disabled={isBusy} onclick={() => invitationState.decline()}
    >{labels.notNow}</Button
  >
{/snippet}

{#snippet providerButton()}
  {#if providerName !== null}
    <ProviderButton
      variant={isPasswordSignInOn ? "outline" : "default"}
      label={providerSignInMessages.continueWith(providerName)}
      onclick={() => void runAndFollow(() => invitationState.continueAtProvider())}
      isDisabled={isBusy}
      isBusy={invitationState.runningAction === "continue-at-provider"}
    />
  {/if}
{/snippet}

<AccountPageFrame title={texts?.title ?? labels.title} description={texts?.description ?? ""}>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4" data-invitation-view={view.kind}>
    {#if invitation !== null}
      <dl class="grid gap-2 rounded-md border p-3 text-sm">
        {#each details as detail (detail.label)}
          <div class="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2">
            <dt class="text-muted-foreground">{detail.label}</dt>
            <dd class="font-medium break-words">{detail.value}</dd>
          </div>
        {/each}
      </dl>
    {/if}
    {#if invitationState.problem}
      <FormProblem lines={invitationState.problem} />
    {/if}

    {#if view.kind === "loading"}
      <p class="text-sm text-muted-foreground" role="status">{labels.loading}</p>
    {:else if view.kind === "not-found"}
      <p bind:this={currentStep} tabindex="-1" class="text-sm outline-none">{labels.notFound}</p>
      <Button variant="outline" class="w-full" href={appHref}>{labels.openApp}</Button>
    {:else if view.kind === "failed"}
      <FormProblem lines={[labels.failed, view.reason]} />
      <Button
        variant="outline"
        class="w-full"
        onclick={() => void runAndFollow(() => invitationState.tryAgain())}
        >{labels.tryAgain}</Button
      >
    {:else if isFormOpen}
      <form class="grid gap-4" onsubmit={submitForm} novalidate>
        <AccountFormField
          id="name"
          label={accountLabels.nameLabel}
          autocomplete="name"
          bind:value={name}
          bind:input={nameInput}
          error={invitationState.fieldErrors.name?.message}
          isDisabled={isBusy}
        />
        <AccountFormField
          id="email"
          type="email"
          label={accountLabels.emailLabel}
          autocomplete="username"
          hint={labels.emailHint}
          value={view.invitation.email}
          bind:input={emailInput}
          error={invitationState.fieldErrors.email?.message}
          isReadOnly
        />
        <AccountFormField
          id="password"
          type="password"
          label={accountLabels.passwordLabel}
          autocomplete="new-password"
          hint={accountLabels.newPasswordHint}
          bind:value={password}
          bind:input={passwordInput}
          error={invitationState.fieldErrors.password?.message}
          isDisabled={isBusy}
        />
        <div class="mt-2 grid gap-2">
          <Button type="submit" class="w-full" disabled={isBusy} aria-busy={isCreatingAccount}>
            {#if isCreatingAccount}
              <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{accountLabels.signingUp}
            {:else}
              {accountLabels.signUp}
            {/if}
          </Button>
          <Button variant="ghost" class="w-full" disabled={isBusy} onclick={() => void closeForm()}
            >{labels.back}</Button
          >
        </div>
      </form>
    {:else if view.kind === "signed-out" && view.invitation.kind === "instance"}
      <p bind:this={currentStep} tabindex="-1" class="text-sm outline-none">
        {signedOutText}
      </p>
      <div class="grid gap-2">
        {#if isPasswordSignInOn}
          <Button class="w-full" disabled={isBusy} onclick={() => void openForm()}
            >{accountLabels.signUp}</Button
          >
        {/if}
        {@render providerButton()}
        {@render notNowButton()}
      </div>
    {:else if view.kind === "signed-out"}
      <p bind:this={currentStep} tabindex="-1" class="text-sm outline-none">
        {signedOutText}
      </p>
      <div class="grid gap-2">
        <!-- With passwords off only an admin signs in there, who finds the way at /login. -->
        {#if isPasswordSignInOn || providerName === null}
          <Button class="w-full" href={signInHref}>{accountLabels.signIn}</Button>
        {/if}
        {@render providerButton()}
        {#if view.invitation.canCreateAccount}
          <Button variant="outline" class="w-full" disabled={isBusy} onclick={() => void openForm()}
            >{accountLabels.signUp}</Button
          >
        {/if}
        {@render notNowButton()}
      </div>
    {:else if view.kind === "signed-in" && view.invitation.kind === "instance"}
      <p bind:this={currentStep} tabindex="-1" class="text-sm break-words outline-none">
        {labels.hasAccount(view.email)}
      </p>
      <Button variant="outline" class="w-full" onclick={() => invitationState.decline()}
        >{labels.openApp}</Button
      >
    {:else if view.kind === "signed-in"}
      <p bind:this={currentStep} tabindex="-1" class="text-sm break-words outline-none">
        {labels.signedInAs(view.email)}
      </p>
      <div class="grid gap-2">
        <Button
          class="w-full"
          disabled={isBusy}
          aria-busy={isBusy}
          onclick={() => void runAndFollow(() => invitationState.accept())}
        >
          {#if isBusy}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{texts?.accepting}
          {:else}
            {texts?.accept}
          {/if}
        </Button>
        {@render notNowButton()}
      </div>
    {:else}
      <p bind:this={currentStep} tabindex="-1" class="text-sm break-words outline-none">
        {view.invitation.kind === "instance"
          ? labels.otherHasAccount(view.invitation.email, view.email)
          : labels.otherAccount(view.invitation.email, view.email)}
      </p>
      <div class="grid gap-2">
        <Button
          class="w-full"
          disabled={isBusy}
          aria-busy={isBusy}
          onclick={() => void runAndFollow(() => invitationState.signOut())}
        >
          {#if isBusy}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.signingOut}
          {:else}
            {labels.signOut}
          {/if}
        </Button>
        {@render notNowButton()}
      </div>
    {/if}
  </div>
</AccountPageFrame>
