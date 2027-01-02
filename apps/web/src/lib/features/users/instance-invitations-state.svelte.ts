// The invitations to the instance on /settings/users (SV-10.2): the pending ones, making one, whose link
// shows once, and revoking. The requests come in as functions, as for the accounts.
import { problemMessageOf } from "#lib/features/teams/request-problem.ts";
import type { SendAgainResult } from "#lib/features/teams/send-again.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { MadeInvitation, PendingInvitation } from "#lib/server-api/teams-client.ts";

import { leaveAfterRefusal, type LeavingPorts } from "./leave-users-page.ts";

export type InvitationsView =
  | { kind: "loading" }
  | { kind: "failed"; reason: string }
  | { kind: "ready"; invitations: PendingInvitation[] };

export type InstanceInvitationsPorts = LeavingPorts & {
  listInvitations(): Promise<PendingInvitation[]>;
  /** False when it cannot be read. */
  readIsEmailOn(): Promise<boolean>;
  invite(email: string): Promise<MadeInvitation>;
  sendInvitationAgain(invitationId: string): Promise<MadeInvitation>;
  revokeInvitation(invitationId: string): Promise<void>;
};

export class InstanceInvitationsState {
  view = $state.raw<InvitationsView>({ kind: "loading" });
  isDialogOpen = $state(false);
  isInviting = $state(false);
  /** Whether invitations go out by mail; nothing here speaks of email otherwise (TM-09.2). */
  isEmailOn = $state(false);
  emailError = $state<string | null>(null);
  /** Why no invitation was made, when it is not about the email. */
  inviteProblem = $state<string | null>(null);
  /** Holds the link, so it is dropped once the dialog is gone. */
  madeInvitation = $state.raw<MadeInvitation | null>(null);
  revokeProblem = $state<string | null>(null);
  revokedEmail = $state<string | null>(null);
  #isRevoking = false;

  readonly #ports: InstanceInvitationsPorts;
  readonly #unexpectedAnswer: string;
  /** Counts the lists asked for, since only the answer to the last one counts. */
  #readCount = 0;

  constructor(ports: InstanceInvitationsPorts, unexpectedAnswer: string) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  async load(): Promise<void> {
    this.#readCount += 1;
    const readNumber = this.#readCount;
    try {
      const [invitations, isEmailOn] = await Promise.all([
        this.#ports.listInvitations(),
        this.#ports.readIsEmailOn(),
      ]);
      if (readNumber === this.#readCount) {
        this.isEmailOn = isEmailOn;
        this.view = { kind: "ready", invitations };
      }
    } catch (error) {
      if (readNumber === this.#readCount && !leaveAfterRefusal(error, this.#ports)) {
        this.view = { kind: "failed", reason: problemMessageOf(error, this.#unexpectedAnswer) };
      }
    }
  }

  /**
   * Reads the list again once the dialog with a link is gone, since the mail has often been sent by
   * then. What is shown stays when that fails.
   */
  async readMailStatusAgain(): Promise<void> {
    if (!this.isEmailOn) {
      return;
    }
    this.#readCount += 1;
    const readNumber = this.#readCount;
    const invitations = await this.#ports.listInvitations().catch(() => null);
    if (invitations !== null && readNumber === this.#readCount) {
      this.view = { kind: "ready", invitations };
    }
  }

  openDialog(): void {
    this.forgetDialog();
    this.isDialogOpen = true;
  }

  /** Closes the dialog, but not while its request runs, since the link would be lost. */
  closeDialog(): void {
    if (!this.isInviting) {
      this.isDialogOpen = false;
    }
  }

  /** Drops what the dialog held, once it is gone. */
  forgetDialog(): void {
    this.emailError = null;
    this.inviteProblem = null;
    this.madeInvitation = null;
  }

  async invite(email: string): Promise<void> {
    if (this.isInviting) {
      return;
    }
    this.isInviting = true;
    this.emailError = null;
    this.inviteProblem = null;
    try {
      this.madeInvitation = await this.#ports.invite(email);
    } catch (error) {
      if (!leaveAfterRefusal(error, this.#ports)) {
        this.emailError =
          error instanceof AuthRequestError ? (error.fields.email?.message ?? null) : null;
        this.inviteProblem =
          this.emailError === null ? problemMessageOf(error, this.#unexpectedAnswer) : null;
      }
      return;
    } finally {
      this.isInviting = false;
    }
    // It may have taken the place of an earlier one.
    await this.load();
  }

  /** Sends a pending invitation again with a new link (TM-09.4). */
  async sendAgain(invitation: PendingInvitation): Promise<SendAgainResult> {
    this.revokeProblem = null;
    this.revokedEmail = null;
    let result: SendAgainResult;
    try {
      result = {
        kind: "made",
        invitation: await this.#ports.sendInvitationAgain(invitation.id),
      };
    } catch (error) {
      if (leaveAfterRefusal(error, this.#ports)) {
        return null;
      }
      result = { kind: "refused", problem: problemMessageOf(error, this.#unexpectedAnswer) };
    }
    // Also after a refusal, since the invitation may be gone. The link does not wait for the list.
    void this.load();
    return result;
  }

  async revoke(invitation: PendingInvitation): Promise<void> {
    if (this.#isRevoking) {
      return;
    }
    this.#isRevoking = true;
    this.revokeProblem = null;
    this.revokedEmail = null;
    try {
      await this.#ports.revokeInvitation(invitation.id);
      this.revokedEmail = invitation.email;
      await this.load();
    } catch (error) {
      if (!leaveAfterRefusal(error, this.#ports)) {
        this.revokeProblem = problemMessageOf(error, this.#unexpectedAnswer);
      }
    } finally {
      this.#isRevoking = false;
    }
  }
}
