// The way out of a settings page whose session ended.
import { goto } from "$app/navigation";
import { resolve } from "$app/paths";
import { page } from "$app/state";

/** Opens /login, which leads back to this page, as the server sends a signed-out visitor (SV-04.14). */
export async function goToSignIn(): Promise<void> {
  const signInAddress = new URL(resolve("/login"), page.url.origin);
  signInAddress.searchParams.set("next", page.url.pathname);
  // eslint-disable-next-line svelte/no-navigation-without-resolve -- built from resolve("/login") above
  await goto(signInAddress, { replaceState: true });
}
