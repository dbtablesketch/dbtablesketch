<script lang="ts">
  // The accounts of the instance for its admin (SV-10): a search, the list and what an admin can do to
  // an account. The app and the design preview both show it. The search is not in the page's address,
  // which a browser and a proxy keep, since it is somebody's name or email.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { onDestroy, onMount, tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { Input } from "@dbtablesketch/ui/components/ui/input/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { usersMessages as labels } from "#lib/i18n/users-messages.ts";

  import UserDialogs from "./user-dialogs.svelte";
  import UserList from "./user-list.svelte";
  import { userMenuButtonId } from "./user-row.svelte";
  import type { UsersState } from "./users-state.svelte.ts";

  let { usersState }: { usersState: UsersState } = $props();

  /** How long typing pauses before the server is asked. */
  const searchPauseMilliseconds = 200;

  const searchId = $props.id();
  const view = $derived(usersState.view);
  let typedText = $state("");
  let searchInput = $state<HTMLInputElement | null>(null);

  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(searchTimer));
  onMount(() => void usersState.load());

  function searchSoon() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(
      () => void usersState.search(typedText.trim()),
      searchPauseMilliseconds,
    );
  }

  async function loadAgain() {
    await usersState.load();
    await tick();
    // The button went with the failure.
    if (document.activeElement === document.body) {
      searchInput?.focus();
    }
  }

  async function showMoreAgain() {
    const lastShown = view.kind === "ready" ? view.users.at(-1) : undefined;
    await usersState.showMore(true);
    await tick();
    // The button went with the failure: the keyboard goes on from the end of what showed.
    if (document.activeElement === document.body && lastShown !== undefined) {
      document.getElementById(userMenuButtonId(lastShown.id))?.focus();
    }
  }

  /** Back to the account's menu, or to the search when the account is not in the list any more. */
  function focusAfterQuestion() {
    const userId = usersState.question?.user.id ?? "";
    (document.getElementById(userMenuButtonId(userId)) ?? searchInput)?.focus();
  }
</script>

<section
  class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
  aria-labelledby="users-heading"
  data-testid="users"
>
  <h2 id="users-heading" class="text-lg font-semibold tracking-tight">{labels.heading}</h2>
  <p class="mt-1 text-sm text-muted-foreground">{labels.description}</p>

  <div class="mt-6 grid max-w-sm gap-1.5">
    <Label for={searchId}>{labels.search}</Label>
    <Input
      id={searchId}
      type="search"
      autocomplete="off"
      spellcheck="false"
      placeholder={labels.searchPlaceholder}
      bind:value={typedText}
      bind:ref={searchInput}
      oninput={searchSoon}
    />
  </div>

  {#if view.kind === "failed"}
    <div class="mt-4 grid gap-3">
      <FormProblem lines={[labels.failed, view.reason]} />
      <div>
        <Button variant="outline" aria-busy={usersState.isReading} onclick={() => void loadAgain()}
          >{labels.tryAgain}</Button
        >
      </div>
    </div>
  {:else if view.kind === "ready" && view.users.length > 0}
    <UserList {usersState} users={view.users} hasMore={view.nextCursor !== null} />
  {/if}

  {#if usersState.moreProblem !== null}
    <div class="mt-4 grid gap-3">
      <FormProblem lines={[labels.moreFailed, usersState.moreProblem]} />
      <div>
        <Button variant="outline" onclick={() => void showMoreAgain()}>{labels.tryAgain}</Button>
      </div>
    </div>
  {/if}

  {#if view.kind !== "failed"}
    <p
      class="mt-4 flex items-center gap-2 text-sm text-muted-foreground"
      role="status"
      data-testid="user-count"
    >
      {#if view.kind === "loading" || usersState.isReading || usersState.isReadingMore}
        <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />
        {usersState.isReadingMore ? labels.loadingMore : labels.loading}
      {:else if view.users.length === 0}
        {labels.noMatches}
      {:else if view.nextCursor === null}
        {labels.allLoaded(view.users.length)}
      {:else}
        {labels.loadedCount(view.users.length)}
      {/if}
    </p>
  {/if}
  <!-- The badge of the account shows it; this says it to a screen reader. -->
  <p class="sr-only" role="status" data-testid="user-notice">
    {usersState.lastChange === null
      ? ""
      : labels.changes[usersState.lastChange.change].done(usersState.lastChange.name)}
  </p>
</section>

<UserDialogs {usersState} onClosed={focusAfterQuestion} />
