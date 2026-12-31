// The signed-in person's own photo on the server (AC-07.4). Apart from account-client.ts, which every
// settings page loads, the static build's too. Every failure is an `AuthRequestError`
// (server-api-request.ts).
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

const ownPhotoPath = "/api/account/avatar";

/** The endpoints of the photo, on a `fetch` that tests can replace. */
export class ProfilePhotoClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /**
   * `PUT` with the small JPEG alone: answers the new photo's id. 415, 413, 422 under `image`, 429
   * `too_many_avatar_changes`.
   */
  async savePhoto(photo: Blob): Promise<string> {
    const answer = await this.#requester.send<{ avatar_id?: unknown } | null>(
      "PUT",
      ownPhotoPath,
      photo,
    );
    if (typeof answer?.avatar_id !== "string") {
      throw new AuthRequestError({
        code: unexpectedAnswerCode,
        message: this.#messages.unexpectedAnswer,
        status: 200,
      });
    }
    return answer.avatar_id;
  }

  /** `DELETE`: also without a photo. */
  async removePhoto(): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", ownPhotoPath);
  }
}
