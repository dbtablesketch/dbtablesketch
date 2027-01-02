// When somebody can no longer be on /settings/users: signed out, or no admin any more.
import { isRefusal, isSignedOut } from "#lib/features/teams/request-problem.ts";

export type LeavingPorts = {
  onSignedOut(): void;
  /** The person is no admin any more, by their own hand or another admin's. */
  onAdminLost(): void;
};

/** Leaves the page when the refusal says that the person cannot be on it, and answers whether it did. */
export function leaveAfterRefusal(error: unknown, ports: LeavingPorts): boolean {
  if (isSignedOut(error)) {
    ports.onSignedOut();
    return true;
  }
  if (isRefusal(error, "forbidden")) {
    ports.onAdminLost();
    return true;
  }
  return false;
}
