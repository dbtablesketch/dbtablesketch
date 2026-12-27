// Deleting somebody's account on /settings/users (SV-10.5): what goes with it, a new owner for each team
// that needs one, and the email typed out. The requests come in as functions, as for the accounts.
import { isEmailTypedOut } from "#lib/features/accounts/email-typed-out.ts";
import { isRefusal, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import type { DeletionOutlook, ListedUser } from "#lib/server-api/users-client.ts";

import { leaveAfterRefusal, type LeavingPorts } from "./leave-users-page.ts";

export type DeletionView =
  | { kind: "loading" }
  /** What would go is not known, so nothing can be deleted. */
  | { kind: "failed"; reason: string }
  /** The account went meanwhile. */
  | { kind: "gone"; reason: string }
  | { kind: "ready"; outlook: DeletionOutlook };

export type UserDeletionPorts = LeavingPorts & {
  readDeletionOutlook(userId: string): Promise<DeletionOutlook>;
  /** `newOwnerIds` has the new owner's id by the id of the team. */
  deleteUser(
    userId: string,
    confirmation: string,
    newOwnerIds: Record<string, string>,
  ): Promise<void>;
  /** The account is gone, by this dialog or before it: the lists are read again. */
  onUserGone(): Promise<void>;
};

export class UserDeletionState {
  /** Stays while the dialog closes, so that its text does not go before it. */
  user = $state.raw<ListedUser | null>(null);
  isOpen = $state(false);
  view = $state.raw<DeletionView>({ kind: "loading" });
  /** The chosen owner by the team's id; a team without a choice is not in it. */
  newOwnerIds = $state.raw<Record<string, string>>({});
  confirmation = $state("");
  isDeleting = $state(false);
  problem = $state<string | null>(null);
  /** The account that was deleted last. */
  deletedUser = $state.raw<ListedUser | null>(null);

  readonly #ports: UserDeletionPorts;
  readonly #unexpectedAnswer: string;
  /** Counts the outlooks asked for, since only the answer to the last one counts. */
  #readCount = 0;

  constructor(ports: UserDeletionPorts, unexpectedAnswer: string) {
    this.#ports = ports;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  /** Whether everything is there that Delete needs. */
  get canDelete(): boolean {
    const { view, user } = this;
    return (
      view.kind === "ready" &&
      user !== null &&
      !this.isDeleting &&
      isEmailTypedOut(this.confirmation, user.email) &&
      view.outlook.ownerlessTeams.every(({ id }) => this.newOwnerIds[id] !== undefined)
    );
  }

  async open(user: ListedUser): Promise<void> {
    this.user = user;
    this.newOwnerIds = {};
    this.confirmation = "";
    this.problem = null;
    this.isOpen = true;
    await this.readOutlook();
  }

  /** Closes the dialog, but not while the account is being deleted. */
  close(): void {
    if (!this.isDeleting) {
      this.isOpen = false;
    }
  }

  chooseOwner(teamId: string, memberId: string): void {
    this.newOwnerIds = { ...this.newOwnerIds, [teamId]: memberId };
  }

  /** Asks what goes with the account, and keeps the owners that can still be chosen. */
  async readOutlook(): Promise<void> {
    const { user } = this;
    if (user === null) {
      return;
    }
    this.#readCount += 1;
    const readNumber = this.#readCount;
    this.view = { kind: "loading" };
    try {
      const outlook = await this.#ports.readDeletionOutlook(user.id);
      if (readNumber === this.#readCount) {
        this.newOwnerIds = stillPossible(this.newOwnerIds, outlook);
        this.view = { kind: "ready", outlook };
      }
    } catch (error) {
      if (readNumber === this.#readCount) {
        await this.#showFailedReading(error);
      }
    }
  }

  async deleteUser(): Promise<void> {
    const { user } = this;
    if (user === null || !this.canDelete) {
      return;
    }
    this.isDeleting = true;
    this.problem = null;
    try {
      await this.#ports.deleteUser(user.id, this.confirmation, this.newOwnerIds);
    } catch (error) {
      await this.#showRefusal(error);
      this.isDeleting = false;
      return;
    }
    // Before the dialog goes, so that the focus finds the list as it is now.
    await this.#ports.onUserGone();
    this.isDeleting = false;
    this.isOpen = false;
    this.deletedUser = user;
  }

  async #showRefusal(error: unknown): Promise<void> {
    if (isRefusal(error, "not_found")) {
      await this.#showFailedReading(error);
      return;
    }
    if (leaveAfterRefusal(error, this.#ports)) {
      return;
    }
    this.problem = problemMessageOf(error, this.#unexpectedAnswer);
    if (isRefusal(error, "last_owner") || isRefusal(error, "not_in_team")) {
      // Somebody joined or left one of the teams meanwhile.
      await this.readOutlook();
    }
  }

  async #showFailedReading(error: unknown): Promise<void> {
    if (leaveAfterRefusal(error, this.#ports)) {
      return;
    }
    const reason = problemMessageOf(error, this.#unexpectedAnswer);
    this.problem = null;
    if (isRefusal(error, "not_found")) {
      this.view = { kind: "gone", reason };
      await this.#ports.onUserGone();
    } else {
      this.view = { kind: "failed", reason };
    }
  }
}

/** The choices whose team still needs an owner and still has that member. */
function stillPossible(
  newOwnerIds: Record<string, string>,
  { ownerlessTeams }: DeletionOutlook,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(newOwnerIds).filter(([teamId, memberId]) =>
      ownerlessTeams.some(
        ({ id, members }) => id === teamId && members.some((member) => member.id === memberId),
      ),
    ),
  );
}
