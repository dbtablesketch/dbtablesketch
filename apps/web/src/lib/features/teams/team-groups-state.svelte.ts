// The state of the page of a team's groups (TM-05.6): the groups with their members and default
// levels, whether the person runs them, and the dialog that is open. The groups are read again after
// every change, and also when the server refuses one since something changed meanwhile. The requests
// come in as functions, so the page on the server and the design preview share it.
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type {
  ListedUserGroup,
  Team,
  TeamMember,
  UserGroupChange,
} from "#lib/server-api/teams-client.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import { isRefusal, isSignedOut, problemMessageOf } from "./request-problem.ts";

type OpenedGroups = {
  team: Team;
  members: TeamMember[];
  /** Everyone first, then by name. */
  groups: ListedUserGroup[];
};

export type TeamGroupsView =
  | { kind: "loading" }
  /** No such team, or the person is not in it: the server does not say which (TM-02.1). */
  | { kind: "not-found" }
  | { kind: "failed"; reason: string }
  | ({ kind: "ready" } & OpenedGroups);

export type GroupDialog =
  | { kind: "new" }
  | { kind: "rename"; group: ListedUserGroup }
  | { kind: "members"; group: ListedUserGroup }
  /** While it counts, the group's number of diagrams is the one from before. */
  | { kind: "delete"; group: ListedUserGroup; isCounting: boolean };

/** What the page asks for and tells, about the groups of one team. */
export type TeamGroupsPorts = {
  readTeam(): Promise<Team>;
  listMembers(): Promise<TeamMember[]>;
  listGroups(): Promise<ListedUserGroup[]>;
  createGroup(name: string, defaultLevel: AccessLevel | null): Promise<void>;
  changeGroup(groupId: string, change: UserGroupChange): Promise<void>;
  deleteGroup(groupId: string): Promise<void>;
  addMember(groupId: string, userId: string): Promise<void>;
  removeMember(groupId: string, userId: string): Promise<void>;
  onSignedOut(): void;
};

/** The page's own words, for what the server does not say. */
export type TeamGroupsTexts = {
  unexpectedAnswer: string;
  created(name: string): string;
  renamed(name: string): string;
  membersSaved(name: string): string;
  deleted(name: string): string;
};

/** Refusals that say the page shows something that is no longer so. */
const outdatedPageCodes = ["forbidden", "not_found"];

export class TeamGroupsState {
  view = $state.raw<TeamGroupsView>({ kind: "loading" });
  /** The dialog shown last; it stays while it fades out, so `isDialogOpen` says if it is open. */
  dialog = $state.raw<GroupDialog | null>(null);
  isDialogOpen = $state(false);
  isBusy = $state(false);
  /** What the last action did. */
  notice = $state("");
  /** Why the last action failed: in the open dialog, or on the page without one. */
  problem = $state<string | null>(null);
  /** What is wrong with the typed name, in the server's words. */
  nameError = $state<string | null>(null);

  /** Row B5: owners and admins run the groups. */
  readonly canManage = $derived(this.view.kind === "ready" && this.view.team.role !== "member");

  readonly #ports: TeamGroupsPorts;
  readonly #texts: TeamGroupsTexts;

  constructor(ports: TeamGroupsPorts, texts: TeamGroupsTexts) {
    this.#ports = ports;
    this.#texts = texts;
  }

  async load(): Promise<void> {
    this.view = { kind: "loading" };
    try {
      await this.#read();
    } catch (error) {
      this.#showUnreadable(error);
    }
  }

  /** The people in the group, by name as the team's list has them. */
  membersOf(group: ListedUserGroup): TeamMember[] {
    return this.view.kind === "ready"
      ? this.view.members.filter(({ userId }) => group.memberUserIds.includes(userId))
      : [];
  }

  openDialog(dialog: GroupDialog): void {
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

  /** Asks before a group is deleted, with its number of diagrams as it is now (TM-05.6). */
  async openDeleteDialog(group: ListedUserGroup): Promise<void> {
    const countingDialog: GroupDialog = { kind: "delete", group, isCounting: true };
    this.openDialog(countingDialog);
    const groups = await this.#ports.listGroups().catch(() => null);
    // Another dialog may be open by now.
    if (this.dialog === countingDialog) {
      const countedGroup = groups?.find(({ id }) => id === group.id);
      this.dialog = {
        kind: "delete",
        group: { ...group, diagramCount: countedGroup?.diagramCount ?? null },
        isCounting: false,
      };
    }
  }

  async create(name: string, defaultLevel: AccessLevel | null): Promise<void> {
    await this.#run(this.#texts.created(name.trim()), () =>
      this.#ports.createGroup(name, defaultLevel),
    );
  }

  async rename(group: ListedUserGroup, name: string): Promise<void> {
    await this.#run(this.#texts.renamed(name.trim()), () =>
      this.#ports.changeGroup(group.id, { name }),
    );
  }

  /** Gives the group another default level, which changes no diagram that is there (TM-05.4). */
  async chooseDefaultLevel(
    group: ListedUserGroup,
    defaultLevel: AccessLevel | null,
    notice: string,
  ): Promise<void> {
    await this.#run(notice, () => this.#ports.changeGroup(group.id, { defaultLevel }));
  }

  /** Sends who joined and who left, one after the other; the rest of the group is not touched. */
  async saveMembers(group: ListedUserGroup, chosenUserIds: string[]): Promise<void> {
    // Somebody chosen may have left the team since the dialog opened.
    const teamMembers = this.view.kind === "ready" ? this.view.members : [];
    const joined = teamMembers
      .map(({ userId }) => userId)
      .filter((userId) => chosenUserIds.includes(userId) && !group.memberUserIds.includes(userId));
    const left = group.memberUserIds.filter((userId) => !chosenUserIds.includes(userId));
    await this.#run(this.#texts.membersSaved(group.name), async () => {
      try {
        for (const userId of joined) {
          await this.#ports.addMember(group.id, userId);
        }
        for (const userId of left) {
          await this.#ports.removeMember(group.id, userId);
        }
      } catch (error) {
        // Some may have been changed before the one that failed.
        await this.#readAgain();
        throw error;
      }
    });
  }

  async delete(group: ListedUserGroup): Promise<void> {
    await this.#run(this.#texts.deleted(group.name), () => this.#ports.deleteGroup(group.id));
  }

  async #read(): Promise<void> {
    const [team, members, groups] = await Promise.all([
      this.#ports.readTeam(),
      this.#ports.listMembers(),
      this.#ports.listGroups(),
    ]);
    this.view = { kind: "ready", team, members, groups };
  }

  /** Reads the groups again and keeps what the page shows when that fails for now. */
  async #readAgain(): Promise<void> {
    try {
      await this.#read();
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

  /** Runs one change at a time, reads the groups again and says what it did, or why it failed. */
  async #run(notice: string, change: () => Promise<void>): Promise<void> {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    this.#clearMessages();
    try {
      await change();
      await this.#readAgain();
      this.isDialogOpen = false;
      this.notice = notice;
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
    const message = problemMessageOf(error, this.#texts.unexpectedAnswer);
    if (error instanceof AuthRequestError) {
      const fieldMessage = error.fields.name?.message;
      if (fieldMessage !== undefined || error.code === "group_name_taken") {
        this.nameError = fieldMessage ?? message;
        return;
      }
      if (outdatedPageCodes.includes(error.code)) {
        // What the dialog asks may no longer make sense, so the reason stands on the page.
        this.isDialogOpen = false;
        this.problem = message;
        await this.#readAgain();
        return;
      }
    }
    this.problem = message;
  }

  #clearProblems(): void {
    this.problem = null;
    this.nameError = null;
  }

  #clearMessages(): void {
    this.#clearProblems();
    this.notice = "";
  }
}
