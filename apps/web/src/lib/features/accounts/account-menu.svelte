<script lang="ts">
  // The signed-in person's avatar in the top right corner of the dashboard and the settings pages on a
  // server (AC-01.9), with their name and email, the way to their profile, and Sign out, which ends
  // as the button on /settings/account does.
  import LogOutIcon from "@lucide/svelte/icons/log-out";
  import UserRoundIcon from "@lucide/svelte/icons/user-round";
  import { onMount } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import PersonAvatar from "#lib/components/person-avatar.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { AccountClient, type ProviderSignOut } from "#lib/server-api/account-client.ts";
  import { AuthClient, type AuthUser } from "#lib/server-api/auth-client.ts";
  import { photoOf } from "#lib/server-api/person-photo.ts";
  import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

  import { signOutHere } from "./sign-out-here.ts";

  type Props = {
    /** The person when the page knows who it is; else the menu asks the server. */
    user?: AuthUser | null;
    /** Where the photo is when it is not on the server, as in the design preview (AC-07). */
    photoAddress?: string | null;
    /** Tells the page who is signed in once the menu has asked, so the page need not ask too. */
    onUserRead?: (user: AuthUser) => void;
  };

  let { user: knownUser = null, photoAddress = null, onUserRead }: Props = $props();

  const labels = messages.settingsPages;
  const authClient = new AuthClient(messages.accountPages);
  let readUser = $state.raw<AuthUser | null>(null);
  const user = $derived(knownUser ?? readUser);
  let isSigningOut = $state(false);

  onMount(async () => {
    if (knownUser === null) {
      // Without an answer the menu works all the same, only without the name.
      readUser = await authClient.currentUser().catch(() => null);
      if (readUser !== null) {
        onUserRead?.(readUser);
      }
    }
  });

  async function signOut() {
    isSigningOut = true;
    let providerSignOut: ProviderSignOut | null = null;
    try {
      providerSignOut = await signOutHere(authClient, new AccountClient(messages.accountPages));
    } catch (error) {
      // A session that already ended is signed out all the same.
      if (!(error instanceof AuthRequestError && error.status === 401)) {
        toast.error(labels.notSignedOut, { description: (error as Error).message });
        isSigningOut = false;
        return;
      }
    }
    await goto(resolve("/login"), {
      replaceState: true,
      state: providerSignOut === null ? {} : { providerSignOut },
    });
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="flex size-8 shrink-0 items-center justify-center rounded-full bg-blueprint-soft text-xs font-semibold text-blueprint hover:ring-2 hover:ring-blueprint/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    data-account-menu
  >
    <!-- Named by its content, not a label, which would have to hold the initials it shows. -->
    <span class="sr-only">{labels.accountMenu}</span>
    {#if user}
      <PersonAvatar
        name={user.name}
        photoAddress={photoAddress ?? photoOf(user.avatar_id).photoAddress ?? null}
        size="medium"
      />
    {:else}
      <UserRoundIcon aria-hidden="true" class="size-4" />
    {/if}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content align="end" class="w-60">
    {#if user}
      <DropdownMenu.Label class="font-normal">
        <span class="block truncate font-medium">{user.name}</span>
        <span class="block truncate text-xs text-muted-foreground">{user.email}</span>
      </DropdownMenu.Label>
      <DropdownMenu.Separator />
    {/if}
    <DropdownMenu.Item onSelect={() => void goto(resolve("/settings/account"))}>
      <UserRoundIcon aria-hidden="true" />{labels.profileSettings}
    </DropdownMenu.Item>
    <DropdownMenu.Item disabled={isSigningOut} onSelect={() => void signOut()}>
      <LogOutIcon aria-hidden="true" />{labels.signOut}
    </DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
