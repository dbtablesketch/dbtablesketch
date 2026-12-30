// Signing out on a page that is about something else, such as an invitation for another account: with the
// session goes what the browser keeps for this account only, as on /settings/account.
import { forgetAssistantChats } from "#lib/features/assistant/forget-chats.ts";
import type { AccountClient } from "#lib/server-api/account-client.ts";
import type { AuthClient } from "#lib/server-api/auth-client.ts";

export async function signOutHere(
  authClient: Pick<AuthClient, "currentUser">,
  accountClient: Pick<AccountClient, "signOut">,
): Promise<void> {
  const user = await authClient.currentUser().catch(() => null);
  await accountClient.signOut();
  if (user !== null) {
    await forgetAssistantChats?.ofAccount(user.id);
  }
}
