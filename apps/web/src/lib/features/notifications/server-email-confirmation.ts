// The confirmation of the signed-in account's email on a server, for the two settings pages with it.
import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
import { messages } from "#lib/i18n/en.ts";
import { AccountClient } from "#lib/server-api/account-client.ts";

import { EmailConfirmationState } from "./email-confirmation-state.svelte.ts";

export function serverEmailConfirmation(): EmailConfirmationState {
  const accountClient = new AccountClient(messages.accountPages);
  return new EmailConfirmationState({
    readAccount: () => accountClient.readAccount(),
    sendConfirmation: () => accountClient.sendEmailConfirmation(),
    onSignedOut: () => void goToSignIn(),
  });
}
