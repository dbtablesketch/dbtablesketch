// The people and groups in Manage access (TM-04.3 to TM-04.5): each change is shown at once, sent on
// its own and put back when the server refuses, so several can be on their way together. The server
// is asked for the list again after each one, since a change to one entry can change what others
// really have. Guests are invited and their invitations revoked here too (TM-06.1, TM-06.5). The
// requests come in as functions, so the app and the design preview share it.
import { SvelteMap, SvelteSet } from "svelte/reactivity";

import type {
  AccessList,
  Grantee,
  GuestInvitation,
  GuestLevel,
  MadeGuestInvitation,
} from "#lib/server-api/access-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { SendAgainResult } from "#lib/features/teams/send-again.ts";
import type { TeamMember, UserGroup } from "#lib/server-api/teams-client.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import {
  entryKeyOf,
  givenLevelOf,
  highestGroupOf,
  isHigher,
  withEntry,
  type AccessEntry,
} from "./people-access-rules.ts";

/** What the list asks for, about the one diagram it shows. */
export type PeopleAccessPorts = {
  /** Null when the session has ended. */
  readOwnUserId(): Promise<string | null>;
  readAccessList(): Promise<AccessList>;
  listMembers(teamId: string): Promise<TeamMember[]>;
  listGroups(teamId: string): Promise<UserGroup[]>;
  setLevel(grantee: Grantee, level: AccessLevel): Promise<void>;
  removeAccess(grantee: Grantee): Promise<void>;
  /** False when it cannot be read. */
  readIsEmailOn(): Promise<boolean>;
  invite(email: string, level: GuestLevel): Promise<MadeGuestInvitation>;
  sendInvitationAgain(invitationId: string): Promise<MadeGuestInvitation>;
  revokeInvitation(invitationId: string): Promise<void>;
};

/** What came of inviting a guest: the link, which is there once, or why there is none. */
export type InviteResult =
  | { kind: "made"; invitation: MadeGuestInvitation }
  | { kind: "refused"; emailError: string | null; problem: string | null };

export type PeopleAccessOptions = {
  loadPorts: () => Promise<PeopleAccessPorts>;
  /** For a failure without the server's words. */
  unexpectedAnswer: string;
  /** The person may not manage access any more, or cannot open the diagram (TM-07.4). */
  onManagingEnded: () => void;
};

export type PeopleAccessStatus = "loading" | "ready" | "failed";

/** A change on its way; the level null takes the entry out. */
type PendingChange = { entry: AccessEntry; level: AccessLevel | null };

export class PeopleAccess {
  readonly #options: PeopleAccessOptions;
  #ports: PeopleAccessPorts | null = null;
  #stored = $state.raw<AccessList | null>(null);
  readonly #pendingChanges = new SvelteMap<string, PendingChange>();
  /** The invitations whose Revoke is on its way. */
  readonly #revokedIds = new SvelteSet<string>();
  #teamMembers = $state.raw<TeamMember[]>([]);
  #teamGroups = $state.raw<UserGroup[]>([]);
  #readCount = 0;

  status = $state<PeopleAccessStatus>("loading");
  /** Why the list could not be loaded. */
  problem = $state("");
  ownUserId = $state<string | null>(null);
  /** Whether invitations go out by mail; nothing here speaks of email otherwise (TM-09.2). */
  isEmailOn = $state(false);

  /** The list to show, with the changes on their way. */
  readonly accessList = $derived.by(() => {
    let accessList = this.#stored;
    if (accessList !== null) {
      for (const { entry, level } of this.#pendingChanges.values()) {
        accessList = withEntry(accessList, entry, level);
      }
    }
    return accessList;
  });

  /** Groups, then people: those whose level can be changed. */
  readonly entries = $derived<AccessEntry[]>([
    ...(this.accessList?.groups ?? []).map((group) => ({ kind: "group" as const, ...group })),
    ...(this.accessList?.people ?? []).map((person) => ({ kind: "person" as const, ...person })),
  ]);

  /** Everybody in the team, and its groups. */
  readonly teamEntries = $derived(
    this.entries.filter((entry) => entry.kind === "group" || !entry.isGuest),
  );
  /** The people with access who are not in the diagram's team (TM-06). */
  readonly guests = $derived(
    this.entries.filter((entry) => entry.kind === "person" && entry.isGuest),
  );
  readonly invitations = $derived(
    (this.accessList?.invitations ?? []).filter(({ id }) => !this.#revokedIds.has(id)),
  );

  /** Whether the list says that nobody but the owner of a personal diagram has access. */
  readonly isOnlyForOwner = $derived(
    this.accessList !== null &&
      this.accessList.teamId === null &&
      this.accessList.people.length === 0,
  );

  /** A team's members and groups that are not in the list yet. */
  readonly #candidates = $derived.by(() => {
    const { accessList } = this;
    if (accessList === null) {
      return [];
    }
    const listedKeys = this.entries.map(entryKeyOf);
    const managerIds = accessList.managers.map(({ userId }) => userId);
    const groups = this.#teamGroups.map(({ id, name, isEveryone }): AccessEntry => ({
      kind: "group",
      groupId: id,
      name,
      isEveryone,
      level: "view",
    }));
    const people = this.#teamMembers
      .filter(({ userId }) => !managerIds.includes(userId))
      .map(({ userId, name, email }): AccessEntry => {
        const highestGroup = highestGroupOf(userId, accessList.groups, this.#teamGroups);
        return {
          kind: "person",
          userId,
          name,
          email,
          isGuest: false,
          grantedLevel: null,
          level: highestGroup?.level ?? "view",
          source:
            highestGroup === null
              ? { kind: "grant" }
              : { kind: "group", groupId: highestGroup.groupId, name: highestGroup.name },
        };
      });
    return [...groups, ...people].filter((entry) => !listedKeys.includes(entryKeyOf(entry)));
  });

  constructor(options: PeopleAccessOptions) {
    this.#options = options;
  }

  /** Reads everything, each time Manage access opens; what was shown before stays meanwhile. */
  async load(): Promise<void> {
    if (this.#stored === null) {
      this.status = "loading";
    }
    const readNumber = ++this.#readCount;
    try {
      this.#ports ??= await this.#options.loadPorts();
      const ports = this.#ports;
      const [ownUserId, accessList, isEmailOn] = await Promise.all([
        ports.readOwnUserId(),
        ports.readAccessList(),
        ports.readIsEmailOn(),
      ]);
      const { teamId } = accessList;
      const [teamMembers, teamGroups] =
        teamId === null
          ? [[], []]
          : await Promise.all([ports.listMembers(teamId), ports.listGroups(teamId)]);
      this.ownUserId = ownUserId;
      this.isEmailOn = isEmailOn;
      this.#teamMembers = teamMembers;
      this.#teamGroups = teamGroups;
      if (readNumber === this.#readCount) {
        this.#stored = accessList;
      }
      this.status = "ready";
    } catch (error) {
      if (this.#endWhenRefused(error)) {
        return;
      }
      this.problem = this.#messageOf(error);
      this.status = "failed";
    }
  }

  /** The members and groups that can be added whose name or email has the text (TM-04.4). */
  findCandidates(searchedText: string): AccessEntry[] {
    const text = searchedText.trim().toLowerCase();
    if (text === "") {
      return [];
    }
    return this.#candidates.filter(
      (entry) =>
        entry.name.toLowerCase().includes(text) ||
        (entry.kind === "person" && entry.email.toLowerCase().includes(text)),
    );
  }

  /** Whether the change takes something from the person who makes it, which is asked first (TM-07.3). */
  isLoweringOneself(entry: AccessEntry, level: AccessLevel | null): boolean {
    return (
      entry.kind === "person" &&
      entry.userId === this.ownUserId &&
      (level === null || isHigher(givenLevelOf(entry), level))
    );
  }

  /**
   * Gives the entry a level, or takes it out of the list with null, and answers why that failed. A
   * change made while another one of the same entry is on its way is sent after it, and only the
   * first call answers the reason, so it is said once.
   */
  async change(entry: AccessEntry, level: AccessLevel | null): Promise<string | null> {
    const ports = this.#ports;
    if (ports === null || this.#stored === null) {
      return null;
    }
    const entryKey = entryKeyOf(entry);
    const isSending = this.#pendingChanges.has(entryKey);
    this.#pendingChanges.set(entryKey, { entry, level });
    if (isSending) {
      return null;
    }
    const grantee: Grantee = {
      kind: entry.kind,
      id: entry.kind === "person" ? entry.userId : entry.groupId,
    };
    let problem: string | null = null;
    try {
      let sentLevel: AccessLevel | null;
      do {
        sentLevel = this.#pendingChanges.get(entryKey)?.level ?? null;
        await (sentLevel === null
          ? ports.removeAccess(grantee)
          : ports.setLevel(grantee, sentLevel));
        this.#stored = withEntry(this.#stored, entry, sentLevel);
      } while (this.#pendingChanges.get(entryKey)?.level !== sentLevel);
    } catch (error) {
      if (this.#endWhenRefused(error)) {
        this.#pendingChanges.delete(entryKey);
        return null;
      }
      problem = this.#messageOf(error);
    }
    this.#pendingChanges.delete(entryKey);
    await this.#readAgain(ports);
    return problem;
  }

  /** Invites a guest (TM-06.1); null when managing access is over. */
  async invite(email: string, level: GuestLevel): Promise<InviteResult | null> {
    const ports = this.#ports;
    if (ports === null) {
      return null;
    }
    try {
      const invitation = await ports.invite(email, level);
      // The link does not wait for the list.
      void this.#readAgain(ports);
      return { kind: "made", invitation };
    } catch (error) {
      if (this.#endWhenRefused(error)) {
        return null;
      }
      const emailError =
        error instanceof AuthRequestError ? (error.fields.email?.message ?? null) : null;
      return {
        kind: "refused",
        emailError,
        problem: emailError === null ? this.#messageOf(error) : null,
      };
    }
  }

  /** Sends a pending invitation again with a new link (TM-09.4). */
  async sendAgain({ id }: GuestInvitation): Promise<SendAgainResult> {
    const ports = this.#ports;
    if (ports === null) {
      return null;
    }
    let result: SendAgainResult;
    try {
      result = { kind: "made", invitation: await ports.sendInvitationAgain(id) };
    } catch (error) {
      if (this.#endWhenRefused(error)) {
        return null;
      }
      result = { kind: "refused", problem: this.#messageOf(error) };
    }
    // Also after a refusal, since the invitation may be gone. The link does not wait for the list.
    void this.#readAgain(ports);
    return result;
  }

  /**
   * Reads the list again once the dialog with a link is gone, since the mail has often been sent by
   * then.
   */
  async readMailStatusAgain(): Promise<void> {
    if (this.isEmailOn && this.#ports !== null) {
      await this.#readAgain(this.#ports);
    }
  }

  /** Takes a pending invitation back (TM-06.5) and answers why that failed. */
  async revoke({ id }: GuestInvitation): Promise<string | null> {
    const ports = this.#ports;
    if (ports === null || this.#revokedIds.has(id)) {
      return null;
    }
    this.#revokedIds.add(id);
    let problem: string | null = null;
    try {
      await ports.revokeInvitation(id);
      if (this.#stored !== null) {
        const invitations = this.#stored.invitations.filter((invitation) => invitation.id !== id);
        this.#stored = { ...this.#stored, invitations };
      }
    } catch (error) {
      problem = this.#endWhenRefused(error) ? null : this.#messageOf(error);
    }
    this.#revokedIds.delete(id);
    await this.#readAgain(ports);
    return problem;
  }

  /** Reads the list again, and keeps what is shown when that fails or a newer read has begun. */
  async #readAgain(ports: PeopleAccessPorts): Promise<void> {
    const readNumber = ++this.#readCount;
    try {
      const accessList = await ports.readAccessList();
      if (readNumber === this.#readCount) {
        this.#stored = accessList;
      }
    } catch (error) {
      this.#endWhenRefused(error);
    }
  }

  #endWhenRefused(error: unknown): boolean {
    const isRefused =
      error instanceof AuthRequestError &&
      (error.code === "forbidden" || error.code === "not_found");
    if (isRefused) {
      this.#options.onManagingEnded();
    }
    return isRefused;
  }

  #messageOf(error: unknown): string {
    return error instanceof AuthRequestError ? error.message : this.#options.unexpectedAnswer;
  }
}
