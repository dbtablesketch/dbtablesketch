<script lang="ts">
  // Sign-in in the server build (SV-04.1): it opens the page `next` names when it is a path on this
  // server, else the start page (page-after-sign-in.ts). The server sends
  // signed-out visitors here with `next` (decision D15 of the server-accounts plan) and shows its
  // own messages for a wrong password (D10) and too many failed sign-ins (D16). It links to
  // /sign-up only while sign-up is open (SV-05.6) and to the playground only while that is
  // (PG-01.5), and sends a signed-in visitor to the start page (AC-01.4). A hash in the address goes
  // along: it may be a link that holds a schema (PG-04). The server never sees it, so this page
  // sends a signed-out visitor with one on to the playground while that is open (PG-04.4). While the
  // instance sends email it links to /forgot-password (AC-05.1). Right after a reset it says so
  // (AC-05.5) and sends nobody on, also one still signed in to another account.
  import { onMount } from "svelte";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import { messages } from "#lib/i18n/en.ts";
  import { AuthClient, type PublicInstance } from "#lib/server-api/auth-client.ts";
  import { playgroundPageForLink } from "#lib/server-api/page-after-sign-in.ts";
  import { PlaygroundClient } from "#lib/server-api/playground-client.ts";
  import { providerSignInAddress } from "#lib/server-api/provider-client.ts";

  import { findPageAfterSignIn } from "./find-page-after-sign-in.ts";
  import LoginPage from "./login-page.svelte";
  import { sendSignedInVisitorHome } from "./signed-in-visitor.ts";

  const labels = messages.accountPages;
  const authClient = new AuthClient(labels);

  /** What the page shows when the server cannot say: the form, and no link. */
  const unknownInstance: PublicInstance = {
    isSignUpOpen: false,
    isEmailOn: false,
    providerName: null,
    isPasswordSignInOn: true,
    isApiOpen: false,
    sourceUrl: null,
  };

  let publicInstance = $state.raw<PublicInstance | null>(null);
  let isPlaygroundOpen = $state(false);
  let isSigningIn = false;

  const next = $derived(page.url.searchParams.get("next"));
  /** Whether /reset-password just led here; a reload forgets it, as where to sign out too. */
  const isPasswordChanged = $derived(page.state.isPasswordChanged === true);

  onMount(() => {
    void sendVisitorOn();
    void readPublicInstance();
  });

  /** Sends a signed-in visitor home, and a signed-out one with a link to the open playground. */
  async function sendVisitorOn() {
    if (isPasswordChanged) {
      await readPlaygroundState();
      return;
    }
    const [isSentHome] = await Promise.all([
      sendSignedInVisitorHome(authClient, page.url.hash),
      readPlaygroundState(),
    ]);
    if (isSentHome || !isPlaygroundOpen || isSigningIn) {
      return;
    }
    const playgroundPage = playgroundPageForLink(next, page.url.origin, page.url.hash);
    if (playgroundPage !== null) {
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the playground's path on this server
      await goto(playgroundPage, { replaceState: true });
    }
  }

  async function readPublicInstance() {
    publicInstance = await authClient.publicInstance().catch(() => unknownInstance);
  }

  async function readPlaygroundState() {
    try {
      isPlaygroundOpen = (await new PlaygroundClient(labels).readStatus()).isOpen;
    } catch {
      // Without an answer it counts as closed, and the link stays hidden.
      isPlaygroundOpen = false;
    }
  }

  async function openPageAskedFor() {
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- a path on this server, checked by pageAfterSignIn
    await goto(await findPageAfterSignIn(new URL(page.url.href)), { replaceState: true });
  }
</script>

<LoginPage
  {publicInstance}
  {isPlaygroundOpen}
  {next}
  providerHref={providerSignInAddress(next)}
  refusalCode={page.url.searchParams.get("error")}
  {isPasswordChanged}
  providerSignOut={page.state.providerSignOut ?? null}
  signIn={async (details) => {
    isSigningIn = true;
    try {
      await authClient.signIn(details);
    } catch (error) {
      isSigningIn = false;
      throw error;
    }
  }}
  onSignedIn={openPageAskedFor}
/>
