<script lang="ts">
  // The settings pages of the server build (11-ui-architecture.md, Routes; SV-05.1): a top bar
  // back to the diagrams, the Settings heading, the navigation (Account, Teams and API tokens for everyone,
  // Notifications while the server sends mails, Instance, Users and Audit log only for an admin) and the section. It reads the signed-in user once
  // and provides it to the sections; the server sends a signed-out visitor to /login first (server-accounts D15), and a
  // session that ends while the page is open goes there too.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { onMount, type Snippet } from "svelte";

  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import AccountMenu from "#lib/features/accounts/account-menu.svelte";
  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { provideSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { apiTokenMessages } from "#lib/i18n/api-token-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { usersMessages } from "#lib/i18n/users-messages.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";

  let { children }: { children: Snippet } = $props();

  const labels = messages.settingsPages;
  const session = provideSettingsSession(new AuthClient(messages.accountPages));

  type SettingsSection = {
    path:
      | "/settings/account"
      | "/settings/notifications"
      | "/settings/teams"
      | "/settings/tokens"
      | "/settings/instance"
      | "/settings/users"
      | "/settings/audit";
    label: string;
  };

  const sections = $derived<SettingsSection[]>([
    { path: "/settings/account", label: labels.account },
    ...(session.isEmailOn
      ? ([
          { path: "/settings/notifications", label: labels.notifications },
        ] satisfies SettingsSection[])
      : []),
    { path: "/settings/teams", label: messages.teamSettings.teams },
    { path: "/settings/tokens", label: apiTokenMessages.heading },
    ...(session.isAdmin
      ? ([
          { path: "/settings/instance", label: labels.instance },
          { path: "/settings/users", label: usersMessages.heading },
          { path: "/settings/audit", label: labels.auditLog },
        ] satisfies SettingsSection[])
      : []),
  ]);

  /** Whether the open page is the section's, or one below it, such as one team's page. */
  function isCurrentSection(sectionAddress: string): boolean {
    const { pathname } = page.url;
    return pathname === sectionAddress || pathname.startsWith(`${sectionAddress}/`);
  }

  onMount(() => {
    void loadSession();
  });

  async function loadSession() {
    await session.load();
    if (session.status === "signed-out") {
      await goToSignIn();
    }
  }
</script>

<SettingsFrame
  sections={session.status === "ready"
    ? sections.map(({ path, label }) => ({
        href: resolve(path),
        label,
        isCurrent: isCurrentSection(resolve(path)),
      }))
    : null}
>
  {#snippet cornerButton()}
    {#if session.status === "ready"}<AccountMenu user={session.user} />{/if}
  {/snippet}
  {#if session.status === "ready"}
    {@render children()}
  {:else if session.status === "failed"}
    <div class="mt-6 grid max-w-md gap-3">
      <FormProblem lines={[labels.loadFailed]} />
      <div>
        <Button variant="outline" onclick={() => void loadSession()}>{labels.tryAgain}</Button>
      </div>
    </div>
  {:else}
    <p class="mt-6 flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
    </p>
  {/if}
</SettingsFrame>
