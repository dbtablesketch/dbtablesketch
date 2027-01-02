<script lang="ts">
  // The pages about a person's emails in the design preview (AC-06): the app's own pages and states on
  // sample answers. Nothing is asked of a server and no mail is sent. Of the account's page it shows
  // the email with what stands below it.
  import { resolve } from "$app/paths";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import ConfirmEmailPage from "#lib/features/notifications/confirm-email-page.svelte";
  import { ConfirmEmailState } from "#lib/features/notifications/confirm-email-state.svelte.ts";
  import { EmailConfirmationState } from "#lib/features/notifications/email-confirmation-state.svelte.ts";
  import EmailConfirmation from "#lib/features/notifications/email-confirmation.svelte";
  import { NotificationSettingsState } from "#lib/features/notifications/notification-settings-state.svelte.ts";
  import NotificationSettings from "#lib/features/notifications/notification-settings.svelte";
  import UnsubscribePage from "#lib/features/notifications/unsubscribe-page.svelte";
  import { UnsubscribeState } from "#lib/features/notifications/unsubscribe-state.svelte.ts";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

  let { viewName }: { viewName: string } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const labels = messages.settingsPages;
  const settingsHref = resolve("/design-preview/notifications/[[state]]", { state: "settings" });
  const accountHref = resolve("/design-preview/notifications/[[state]]", {
    state: "account-not-confirmed",
  });
  const user = { id: "ada", name: "Ada Admin", email: "ada@example.com", role: "member" };

  const unreachable = {
    code: "unreachable",
    message: messages.accountPages.unreachable,
    status: 0,
  };
  /** What the server answers in the states that show a refusal. */
  const refusals: Record<string, ConstructorParameters<typeof AuthRequestError>[0]> = {
    "settings-failed": unreachable,
    "account-too-often": {
      code: "too_many_email_confirmations",
      message: "Too many confirmation emails. Try again later.",
      status: 429,
      retryAfterSeconds: 600,
    },
    "confirm-not-working": { code: "confirmation_not_found", message: "", status: 404 },
    "confirm-failed": unreachable,
    "unsubscribe-failed": unreachable,
    "unsubscribe-not-working": { code: "unsubscribe_link_not_found", message: "", status: 404 },
  };

  async function answer() {
    const refusal = refusals[openedView];
    if (refusal !== undefined) {
      throw new AuthRequestError(refusal);
    }
  }

  const isConfirmed = openedView === "account-confirmed" || /^settings(?!-not)/.test(openedView);
  const confirmationState = new EmailConfirmationState({
    readAccount: async () => ({
      ...user,
      email_confirmed: isConfirmed,
      has_password: true,
      provider_connected: false,
      teams_from_provider: [],
    }),
    sendConfirmation: answer,
    onSignedOut: () => undefined,
  });
  const settingsState = new NotificationSettingsState({
    readSwitches: async () => ({
      diagram_shared: true,
      invitation_accepted: true,
      discussion_mention: true,
      discussion_reply: true,
    }),
    changeSwitch: answer,
    onSignedOut: () => undefined,
  });
  const confirmEmailState = new ConfirmEmailState({
    currentUser: async () => (openedView === "confirm-signed-out" ? null : user),
    confirmEmail: answer,
    signOut: async () => undefined,
    forgetToken: () => undefined,
    onSignedOut: () => undefined,
  });
  const unsubscribeState = new UnsubscribeState({ unsubscribe: answer });
  void openView();

  async function openView() {
    if (openedView.startsWith("confirm-")) {
      await confirmEmailState.open(openedView === "confirm-link-missing" ? null : "preview");
    } else if (openedView.startsWith("unsubscribe")) {
      unsubscribeState.open(
        openedView === "unsubscribe-link-missing" ? "" : "diagram_shared.ada.preview",
      );
      if (openedView !== "unsubscribe") {
        await unsubscribeState.turnOff();
      }
    } else {
      await confirmationState.load();
      await settingsState.load();
      if (openedView === "account-sent" || openedView === "account-too-often") {
        await confirmationState.send();
      } else if (openedView === "settings-saved" || openedView === "settings-failed") {
        await settingsState.change("invitation_accepted", false);
      }
    }
  }

  const isAccountShown = openedView.startsWith("account-");
  const sections = [
    { href: accountHref, label: labels.account, isCurrent: isAccountShown },
    { href: settingsHref, label: labels.notifications, isCurrent: !isAccountShown },
    {
      href: resolve("/design-preview/teams/[[state]]", { state: "list" }),
      label: messages.teamSettings.teams,
      isCurrent: false,
    },
  ];
</script>

{#if openedView.startsWith("confirm-")}
  <ConfirmEmailPage
    {confirmEmailState}
    signInHref={accountHref}
    {accountHref}
    appHref={accountHref}
  />
{:else if openedView.startsWith("unsubscribe")}
  <UnsubscribePage {unsubscribeState} {settingsHref} />
{:else}
  <SettingsFrame {sections}>
    {#if isAccountShown}
      <section
        class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
        aria-labelledby="profile-heading"
      >
        <h2 id="profile-heading" class="text-lg font-semibold tracking-tight">{labels.profile}</h2>
        <p class="mt-1 text-sm text-muted-foreground">{labels.profileDescription}</p>
        <div class="mt-6 grid max-w-md gap-4">
          <AccountFormField
            id="email"
            type="email"
            label={labels.emailLabel}
            autocomplete="email"
            value={user.email}
          />
          <EmailConfirmation {confirmationState} isConfirmedShown />
        </div>
      </section>
    {:else}
      <NotificationSettings {settingsState} {confirmationState} />
    {/if}
  </SettingsFrame>
{/if}
