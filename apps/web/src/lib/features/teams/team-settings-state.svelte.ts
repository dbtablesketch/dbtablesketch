// The state of one team's page (TM-02.6): the team, its people and invitations, what the person's
// role lets them do, and the dialog that is open. The server judges every request again: when it
// refuses since something changed meanwhile, the page says why and reads the team again. The
// requests come in as functions, so the page on the server and the design preview share it.
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type {
  InvitedRole,
  MadeInvitation,
  PendingInvitation,
  Team,
  TeamMember,
  TeamRole,
} from "#lib/server-api/teams-client.ts";

import { isRefusal, isSignedOut, problemMessageOf } from "./request-problem.ts";
import type { SendAgainResult } from "./send-again.ts";

export type OpenedTeam = {
  team: Team;
  members: TeamMember[];
  /** Empty for a member, who does not see them. */
  invitations: PendingInvitation[];
};

export type TeamSettingsView =
  | { kind: "loading" }
  /** No such team, or the person is not in it: the server does not say which (TM-02.1). */
  | { kind: "not-found" }
  | { kind: "failed"; reason: string }
  | ({ kind: "ready" } & OpenedTeam);

export type TeamDialog =
  | { kind: "invite" }
  /** The only time the link is there to copy (TM-01.2). */
  | { kind: "invitation-link"; invitation: MadeInvitation }
  | { kind: "remove"; member: TeamMember }
  | { kind: "lower-own-role"; member: TeamMember; role: TeamRole }
  | { kind: "leave" }
  /** Why the last owner cannot leave, and what to do (TM-02.4). */
  | { kind: "only-owner" }
  /** Without a count when it could not be read. */
  | { kind: "delete"; diagramCount: number | null; isCounting: boolean };

/** What the page asks for and tells, about the one team it shows. */
export type TeamSettingsPorts = {
  readTeam(): Promise<Team>;
  listMembers(): Promise<TeamMember[]>;
  listInvitations(): Promise<PendingInvitation[]>;
  renameTeam(name: string): Promise<Team>;
  changeRole(userId: string, role: TeamRole): Promise<TeamMember>;
  removeMember(userId: string): Promise<void>;
  leaveTeam(): Promise<void>;
  /** False when it cannot be read. */
  readIsEmailOn(): Promise<boolean>;
  invite(email: string, role: InvitedRole): Promise<MadeInvitation>;
  sendInvitationAgain(invitationId: string): Promise<MadeInvitation>;
  revokeInvitation(invitationId: string): Promise<void>;
  countDiagrams(): Promise<number>;
  deleteTeam(confirmation: string): Promise<void>;
  onLeft(team: Team): void;
  onDeleted(team: Team): void;
  onSignedOut(): void;
};

/** The page's own words, for what the server does not say. */
export type TeamSettingsTexts = {
  unexpectedAnswer: string;
  renamed: string;
  roleNames: Record<TeamRole, string>;
  roleChanged(name: string, roleName: string): string;
  removed(name: string): string;
  revoked(email: string): string;
};

/** Refusals that say the page shows something that is no longer so. */
const outdatedPageCodes = ["forbidden", "not_found", "last_owner"];

const rolesFromLowToHigh: TeamRole[] = ["member", "admin", "owner"];

export class TeamSettingsState {
  view = $state.raw<TeamSettingsView>({ kind: "loading" });
  /** The dialog shown last; it stays while it fades out, so `isDialogOpen` says if it is open. */
  dialog = $state.raw<TeamDialog | null>(null);
  isDialogOpen = $state(false);
  isBusy = $state(false);
  /** Whether invitations go out by mail; nothing on the page speaks of email otherwise (TM-09.2). */
  isEmailOn = $state(false);
  /** Whether teams take members from the sign-in provider now, which then decides about those (TM-10.4). */
  isProviderInCharge = $state(false);
  /** What the last action did. */
  notice = $state("");
  /** Why the last action failed: in the open dialog, or on the page without one. */
  problem = $state<string | null>(null);
  /** The server's messages by the field's name (`name`, `email`). */
  fieldErrors = $state.raw<Record<string, string>>({});

  readonly #openedTeam = $derived(this.view.kind === "ready" ? this.view : null);
  readonly role = $derived<TeamRole>(this.#openedTeam?.team.role ?? "member");
  /** Row B5: invite, remove, change roles, rename. */
  readonly canManage = $derived(this.role !== "member");
  /** Row B6: owners, and deleting the team. */
  readonly isOwner = $derived(this.role === "owner");
  readonly isOnlyOwner = $derived(
    this.isOwner &&
      this.#openedTeam?.members.filter((member) => member.role === "owner").length === 1,
  );

  readonly ownUserId: string;
  readonly #ports: TeamSettingsPorts;
  readonly #texts: TeamSettingsTexts;

  constructor(ownUserId: string, ports: TeamSettingsPorts, texts: TeamSettingsTexts) {
    this.ownUserId = ownUserId;
    this.#ports = ports;
    this.#texts = texts;
  }

  async load(): Promise<void> {
    this.view = { kind: "loading" };
    try {
      const [openedTeam, isEmailOn] = await Promise.all([
        this.#readTeam(),
        this.#ports.readIsEmailOn(),
      ]);
      this.isEmailOn = isEmailOn;
      this.view = { kind: "ready", ...openedTeam };
    } catch (error) {
      this.#showUnreadable(error);
    }
  }

  /**
   * Reads the team again once the dialog with a link is gone, since the mail has often been sent by
   * then. What an action changed meanwhile is newer and stays.
   */
  async readMailStatusAgain(): Promise<void> {
    const shownView = this.view;
    if (!this.isEmailOn || shownView.kind !== "ready" || this.isBusy) {
      return;
    }
    const openedTeam = await this.#readTeam().catch(() => null);
    if (openedTeam !== null && this.view === shownView && !this.isBusy) {
      this.view = { kind: "ready", ...openedTeam };
    }
  }

  /** The roles the person may give this member; none when they may not change the member's. */
  rolesFor(member: TeamMember): TeamRole[] {
    if (!this.#canChange(member)) {
      return [];
    }
    if (this.isDecidedByProvider(member)) {
      // An owner is made by hand, and the membership is one by hand from then on.
      return this.isOwner ? [member.role, "owner"] : [];
    }
    return this.isOwner ? rolesFromLowToHigh : ["member", "admin"];
  }

  /** Oneself leaves instead. */
  canRemove(member: TeamMember): boolean {
    return (
      member.userId !== this.ownUserId &&
      this.#canChange(member) &&
      !this.isDecidedByProvider(member)
    );
  }

  /** Whether the provider would take a change of this member back at their next sign-in (TM-10.4). */
  isDecidedByProvider(member: TeamMember): boolean {
    return this.isProviderInCharge && member.isFromProvider === true && member.role !== "owner";
  }

  openDialog(dialog: TeamDialog): void {
    this.#clearMessages();
    this.dialog = dialog;
    this.isDialogOpen = true;
  }

  closeDialog(): void {
    if (this.isBusy) {
      return;
    }
    this.isDialogOpen = false;
    this.#clearProblems();
  }

  openLeaveDialog(): void {
    this.openDialog({ kind: this.isOnlyOwner ? "only-owner" : "leave" });
  }

  /** Opens the dialog of deleting the team, which counts the diagrams that go with it (TM-01.8). */
  async openDeleteDialog(): Promise<void> {
    const countingDialog: TeamDialog = { kind: "delete", diagramCount: null, isCounting: true };
    this.openDialog(countingDialog);
    const diagramCount = await this.#ports.countDiagrams().catch(() => null);
    // Another dialog may be open by now.
    if (this.dialog === countingDialog) {
      this.dialog = { kind: "delete", diagramCount, isCounting: false };
    }
  }

  async rename(name: string): Promise<void> {
    await this.#run(async () => {
      const team = await this.#ports.renameTeam(name);
      this.#show({ team });
      this.notice = this.#texts.renamed;
    });
  }

  /** Gives a member a role; lowering one's own asks first, since nobody can take it back alone. */
  async chooseRole(member: TeamMember, role: TeamRole): Promise<void> {
    if (role === member.role) {
      return;
    }
    const isLower = rolesFromLowToHigh.indexOf(role) < rolesFromLowToHigh.indexOf(member.role);
    if (member.userId === this.ownUserId && isLower) {
      this.openDialog({ kind: "lower-own-role", member, role });
      return;
    }
    await this.changeRole(member, role);
  }

  async changeRole(member: TeamMember, role: TeamRole): Promise<void> {
    await this.#run(async () => {
      const changedMember = await this.#ports.changeRole(member.userId, role);
      if (member.userId === this.ownUserId) {
        // What the page may show depends on it.
        await this.#readAgain();
      } else {
        this.#show({
          members: this.#members.map((entry) =>
            entry.userId === changedMember.userId ? changedMember : entry,
          ),
        });
      }
      this.isDialogOpen = false;
      this.notice = this.#texts.roleChanged(member.name, this.#texts.roleNames[role]);
    });
  }

  async remove(member: TeamMember): Promise<void> {
    await this.#run(async () => {
      await this.#ports.removeMember(member.userId);
      // The invitations the member made are gone too (TM-01.7).
      await this.#readAgain();
      this.isDialogOpen = false;
      this.notice = this.#texts.removed(member.name);
    });
  }

  async leave(): Promise<void> {
    await this.#run(async () => {
      await this.#ports.leaveTeam();
      this.isDialogOpen = false;
      if (this.#openedTeam !== null) {
        this.#ports.onLeft(this.#openedTeam.team);
      }
    });
  }

  /** Makes an invitation and shows its link, which no later answer holds. */
  async invite(email: string, role: InvitedRole): Promise<void> {
    await this.#run(async () => {
      const invitation = await this.#ports.invite(email, role);
      // Before anything else is asked, so nothing that fails later can lose the link.
      this.dialog = { kind: "invitation-link", invitation };
      await this.#readAgain();
    });
  }

  /** Sends a pending invitation again with a new link (TM-09.4), for a dialog of its own. */
  async sendAgain(invitation: PendingInvitation): Promise<SendAgainResult> {
    if (this.isBusy) {
      return null;
    }
    this.isBusy = true;
    this.#clearMessages();
    let result: SendAgainResult;
    try {
      result = {
        kind: "made",
        invitation: await this.#ports.sendInvitationAgain(invitation.id),
      };
    } catch (error) {
      if (isSignedOut(error)) {
        this.#showUnreadable(error);
        result = null;
      } else {
        result = {
          kind: "refused",
          problem: problemMessageOf(error, this.#texts.unexpectedAnswer),
        };
      }
    }
    if (result !== null) {
      // Also after a refusal: the invitation may be gone, or the person's role lower.
      await this.#readAgain();
    }
    this.isBusy = false;
    return result;
  }

  async revoke(invitation: PendingInvitation): Promise<void> {
    await this.#run(async () => {
      await this.#ports.revokeInvitation(invitation.id);
      if (this.#openedTeam !== null) {
        this.#show({
          invitations: this.#openedTeam.invitations.filter(({ id }) => id !== invitation.id),
        });
      }
      this.notice = this.#texts.revoked(invitation.email);
    });
  }

  async deleteTeam(confirmation: string): Promise<void> {
    await this.#run(async () => {
      await this.#ports.deleteTeam(confirmation);
      this.isDialogOpen = false;
      if (this.#openedTeam !== null) {
        this.#ports.onDeleted(this.#openedTeam.team);
      }
    });
  }

  get #members(): TeamMember[] {
    return this.#openedTeam?.members ?? [];
  }

  /** Rows B5 and B6: only an owner changes an owner, and the last one stays. */
  #canChange(member: TeamMember): boolean {
    if (member.role !== "owner") {
      return this.canManage;
    }
    return this.isOwner && !this.isOnlyOwner;
  }

  async #readTeam(): Promise<OpenedTeam> {
    const [team, members] = await Promise.all([this.#ports.readTeam(), this.#ports.listMembers()]);
    if (team.role === "member") {
      return { team, members, invitations: [] };
    }
    try {
      return { team, members, invitations: await this.#ports.listInvitations() };
    } catch (error) {
      if (isRefusal(error, "forbidden")) {
        // The role was lowered between the two requests.
        return { team: { ...team, role: "member" }, members, invitations: [] };
      }
      throw error;
    }
  }

  /** Reads the team again and keeps what the page shows when that fails for now. */
  async #readAgain(): Promise<void> {
    try {
      this.view = { kind: "ready", ...(await this.#readTeam()) };
    } catch (error) {
      if (isSignedOut(error) || isRefusal(error, "not_found")) {
        this.#showUnreadable(error);
      }
    }
  }

  #showUnreadable(error: unknown): void {
    if (isSignedOut(error)) {
      this.isDialogOpen = false;
      this.#ports.onSignedOut();
    } else if (isRefusal(error, "not_found")) {
      this.isDialogOpen = false;
      this.view = { kind: "not-found" };
    } else {
      this.view = {
        kind: "failed",
        reason: problemMessageOf(error, this.#texts.unexpectedAnswer),
      };
    }
  }

  #show(changes: Partial<OpenedTeam>): void {
    if (this.view.kind === "ready") {
      this.view = { ...this.view, ...changes };
    }
  }

  /** Runs one action at a time and shows why it failed. */
  async #run(steps: () => Promise<void>): Promise<void> {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    this.#clearMessages();
    try {
      await steps();
    } catch (error) {
      await this.#showFailure(error);
    } finally {
      this.isBusy = false;
    }
  }

  async #showFailure(error: unknown): Promise<void> {
    if (isSignedOut(error)) {
      this.#showUnreadable(error);
      return;
    }
    if (error instanceof AuthRequestError) {
      const fieldErrors = Object.entries(error.fields);
      if (fieldErrors.length > 0) {
        this.fieldErrors = Object.fromEntries(
          fieldErrors.map(([fieldName, { message }]) => [fieldName, message]),
        );
        return;
      }
      if (outdatedPageCodes.includes(error.code)) {
        // What the dialog asks may no longer make sense, so the reason stands on the page.
        this.isDialogOpen = false;
        this.problem = error.message;
        await this.#readAgain();
        return;
      }
    }
    this.problem = problemMessageOf(error, this.#texts.unexpectedAnswer);
  }

  #clearProblems(): void {
    this.problem = null;
    this.fieldErrors = {};
  }

  #clearMessages(): void {
    this.#clearProblems();
    this.notice = "";
  }
}
