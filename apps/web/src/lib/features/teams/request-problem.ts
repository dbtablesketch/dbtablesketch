// Why a request of the team pages failed, in the server's words where it has some.
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

/** The server's message, or the page's own words for a failure without one. */
export function problemMessageOf(error: unknown, unexpectedAnswer: string): string {
  return error instanceof AuthRequestError ? error.message : unexpectedAnswer;
}

/** Whether the server refused with this code. */
export function isRefusal(error: unknown, code: string): boolean {
  return error instanceof AuthRequestError && error.code === code;
}

/** Whether the session ended while the page was open. */
export function isSignedOut(error: unknown): boolean {
  return error instanceof AuthRequestError && error.status === 401;
}
