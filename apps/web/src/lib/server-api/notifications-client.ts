// The switches for the emails a person gets (AC-06.5) and the link in each that turns its kind off
// (AC-06.6). The token goes in the body only. Every failure is an `AuthRequestError`.
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

/** The kinds as the API names them, in the order the page lists them. */
export const notificationKinds = [
  "diagram_shared",
  "invitation_accepted",
  "discussion_mention",
  "discussion_reply",
] as const;

export type NotificationKind = (typeof notificationKinds)[number];

/** Whether the person gets each kind. */
export type NotificationSwitches = Record<NotificationKind, boolean>;

const notificationsPath = "/api/account/notifications";

export class NotificationsClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/account/notifications`. */
  async readSwitches(): Promise<NotificationSwitches> {
    return this.#requester.send<NotificationSwitches>("GET", notificationsPath);
  }

  /** `PUT` with one kind; every other one stays as it is. */
  async changeSwitch(kind: NotificationKind, isOn: boolean): Promise<void> {
    await this.#requester.sendWithoutAnswer("PUT", notificationsPath, { [kind]: isOn });
  }

  /** `POST /api/unsubscribe`: turns the token's kind off for its account, signed in or not. */
  async unsubscribe(token: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("POST", "/api/unsubscribe", { token });
  }
}

/** The kind a link's token is for, which stands before its first dot; null for no kind of ours. */
export function notificationKindOf(token: string): NotificationKind | null {
  const kindName = token.split(".", 1)[0];
  return notificationKinds.find((kind) => kind === kindName) ?? null;
}
