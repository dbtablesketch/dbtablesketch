<script lang="ts" module>
  /** The button of an account's menu, which gets the focus back after a question. */
  export const userMenuButtonId = (userId: string) => `user-menu-${userId}`;
</script>

<script lang="ts">
  // One account of /settings/users (SV-10.1) with the menu of what an admin can do to it (SV-10.3,
  // SV-10.4, SV-10.5, AC-07.7). What the last admin may not do to themself stays in the menu and says why. One's
  // own account is deleted on /settings/account, with the password.
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import PersonAvatar from "#lib/components/person-avatar.svelte";
  import { describeReleaseDate } from "#lib/features/settings/update-check-text.ts";
  import { usersMessages as labels } from "#lib/i18n/users-messages.ts";
  import type { ListedUser } from "#lib/server-api/users-client.ts";

  import { changesOf, nameOf, type UsersState } from "./users-state.svelte.ts";

  type Props = { usersState: UsersState; user: ListedUser; onDelete: () => void };

  let { usersState, user, onDelete }: Props = $props();

  const badgeClass = "rounded-full border px-2 py-0.5 text-xs leading-4 font-medium";
</script>

<div class="flex items-start gap-3 px-3 py-2.5 text-sm">
  <PersonAvatar name={nameOf(user)} photoAddress={user.photoAddress ?? null} size="medium" />
  <div class="grid min-w-0 flex-1 gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1fr)_11.5rem]">
    <div class="min-w-0">
      <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span class="min-w-0 font-medium wrap-anywhere">
          {nameOf(user)}
          {#if user.id === usersState.ownUserId}
            <span class="font-normal text-muted-foreground">{labels.you}</span>
          {/if}
        </span>
        {#if user.role === "admin"}
          <span class={[badgeClass, "bg-accent text-accent-foreground"]}>{labels.admin}</span>
        {/if}
        {#if user.isSuspended}
          <span class={[badgeClass, "border-destructive/50 text-destructive"]}
            >{labels.suspended}</span
          >
        {/if}
      </p>
      {#if user.name !== ""}
        <p class="wrap-anywhere text-muted-foreground">{user.email}</p>
      {/if}
    </div>
    <div class="text-xs leading-5 text-muted-foreground">
      <p>{labels.created(describeReleaseDate(user.createdAt))}</p>
      <p>
        {user.lastSignInAt === null
          ? labels.noSignIn
          : labels.lastSignIn(describeReleaseDate(user.lastSignInAt))}
      </p>
    </div>
  </div>
  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      {#snippet child({ props })}
        <Button
          variant="ghost"
          size="icon-sm"
          {...props}
          id={userMenuButtonId(user.id)}
          aria-label={labels.actionsFor(nameOf(user))}
        >
          <EllipsisIcon aria-hidden="true" />
        </Button>
      {/snippet}
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="w-56">
      {#each changesOf(user, usersState.ownUserId) as change (change)}
        {#if usersState.isForbidden(user, change)}
          <!-- Not `disabled`, which the arrow keys pass over: the reason is for everybody. -->
          <DropdownMenu.Item onSelect={(event) => event.preventDefault()}>
            {#snippet child({ props })}
              <div {...props} aria-disabled="true">
                <span class="grid gap-0.5">
                  <span class="opacity-60">{labels.changes[change].action}</span>
                  <span class="text-xs">{labels.lastAdminReason}</span>
                </span>
              </div>
            {/snippet}
          </DropdownMenu.Item>
        {:else}
          <DropdownMenu.Item
            variant={change === "suspend" || change === "remove-photo" ? "destructive" : "default"}
            onSelect={() => usersState.ask(user, change)}
          >
            {labels.changes[change].action}
          </DropdownMenu.Item>
        {/if}
      {/each}
      {#if user.id !== usersState.ownUserId}
        <DropdownMenu.Item variant="destructive" onSelect={onDelete}>
          {labels.deleteAccount}
        </DropdownMenu.Item>
      {/if}
    </DropdownMenu.Content>
  </DropdownMenu.Root>
</div>
