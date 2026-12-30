<script lang="ts">
  // The photo on the account page in the design preview (AC-07.1, AC-07.2): the app's own section above
  // the account page, on sample answers. A file that is chosen here stays in the page: nothing is sent,
  // and nothing outlives a reload.
  import { onDestroy } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import AccountMenu from "#lib/features/accounts/account-menu.svelte";
  import AccountPage from "#lib/features/accounts/account-page.svelte";
  import ProfilePhotoSection from "#lib/features/accounts/profile-photo-section.svelte";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { provideSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";

  import { previewBrokenPhoto, previewPhotoOf } from "./preview-photos.ts";
  import { previewAccountFetch } from "./preview-sign-in.ts";

  let { viewName }: { viewName: "none" | "photo" | "refused" | "not-loaded" } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const ownAddress = resolve("/design-preview/profile-photo/[[state]]", { state: openedView });
  const signInAddress = resolve("/design-preview/sign-in/[[state]]", { state: "provider" });

  const fetchFunction = previewAccountFetch("account", {
    name: "Shibbir",
    email: "shibbir@example.com",
  });
  const session = provideSettingsSession(new AuthClient(messages.accountPages, fetchFunction));
  void session.load();

  const firstPhotos = {
    none: null,
    refused: null,
    photo: previewPhotoOf("shibbir"),
    "not-loaded": previewBrokenPhoto,
  };
  let photoAddress = $state<string | null>(firstPhotos[openedView]);
  let savedAddress: string | null = null;

  function show(photo: Blob | null) {
    if (savedAddress !== null) {
      URL.revokeObjectURL(savedAddress);
    }
    savedAddress = photo === null ? null : URL.createObjectURL(photo);
    photoAddress = savedAddress;
  }

  onDestroy(() => show(null));

  const sections = [{ href: ownAddress, label: messages.settingsPages.account, isCurrent: true }];
  const openSignIn = () => goto(signInAddress);
</script>

<SettingsFrame {sections}>
  {#snippet cornerButton()}
    {#if session.status === "ready"}<AccountMenu user={session.user} {photoAddress} />{/if}
  {/snippet}
  {#if session.status === "ready" && session.user}
    <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
      <ProfilePhotoSection
        name={session.user.name}
        {photoAddress}
        onSave={async (photo) => {
          if (openedView === "refused") {
            throw new Error("Something went wrong on the server.");
          }
          show(photo);
        }}
        onRemove={async () => show(null)}
      />
      <AccountPage
        refusalCode={null}
        {ownAddress}
        leaveTo={() => void openSignIn()}
        onSignedOut={openSignIn}
        onSessionEnded={openSignIn}
        {fetchFunction}
      />
    </div>
  {/if}
</SettingsFrame>
