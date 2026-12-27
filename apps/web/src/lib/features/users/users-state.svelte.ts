// The state of /settings/users (SV-10): the accounts that match the search, more of them as the list is
// scrolled, and the question before a change. The requests come in as functions, so the page on the
// server and the design preview share it.
import { isRefusal, isSignedOut, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import type { InstanceRole, ListedUser, UserPage } from "#lib/server-api/users-client.ts";

/** What an admin does to an account from its menu. */
export type UserChange = "suspend" | "unsuspend" | "make-admin" | "remove-admin";

export type UsersView =
  | { kind: "loading" }
  | { kind: "failed"; reason: string }
  | { kind: "ready"; users: ListedUser[]; nextCursor: string | null };

/** The question before a change, and what came of it when it failed. */
export type UserQuestion = {
  user: ListedUser;
  change: UserChange;
  problem: string | null;
  /** Whether asking again can help; not when the account is gone or its person the last admin. */
  canBeAnswered: boolean;
};

/** What the page asks for and tells. */
export type UsersPorts = {
  /** The admin who looks at the page. */
  ownUserId: string;
  readPage(searchedText: string, cursor: string | null): Promise<UserPage>;
  setSuspended(userId: string, isSuspended: boolean): Promise<void>;
  setRole(userId: string, role: InstanceRole): Promise<void>;
  onSignedOut(): void;
  /** The person is no admin any more, by their own hand or another admin's. */
  onAdminLost(): void;
};

/** The name to call an account by. */
export const nameOf = (user: ListedUser): string => (user.name === "" ? user.email : user.name);

/** The two changes an account's menu offers, by what it is now. */
export const changesOf = (user: ListedUser): UserChange[] => [
  user.isSuspended ? "unsuspend" : "suspend",
  user.role === "admin" ? "remove-admin" : "make-admin",
];

export class UsersState {
  view = $state.raw<UsersView>({ kind: "loading" });
  /** The text the shown accounts were searched with. */
  searchedText = $state("");
  /** Whether the first page of this search is on its way; what was there before still shows. */
  isReading = $state(false);
  isReadingMore = $state(false);
  /** Why the next page did not come. */
  moreProblem = $state<string | null>(null);
  /** Stays while the dialog closes, so that its text does not go before it. */
  question = $state.raw<UserQuestion | null>(null);
  isQuestionOpen = $state(false);
  isChanging = $state(false);
  /** The last change that was made. */
  lastChange = $state.raw<{ change: UserChange; name: string } | null>(null);

  readonly ownUserId: string;
  #lastAdminId = $state<string | null>(null);

  readonly #ports: UsersPorts;
  readonly #unexpectedAnswer: string;
  /** Counts the lists asked for, since only the answer to the last one counts. */
  #readCount = 0;

  constructor(ports: UsersPorts, unexpectedAnswer: string) {
    this.#ports = ports;
    this.ownUserId = ports.ownUserId;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  /** Whether the server would refuse the change, since no admin would be left (SV-10.4). */
  isForbidden(user: ListedUser, change: UserChange): boolean {
    return user.id === this.#lastAdminId && (change === "suspend" || change === "remove-admin");
  }

  /** Shows the accounts with this text in their name or email. */
  async search(searchedText: string): Promise<void> {
    if (searchedText !== this.searchedText) {
      this.searchedText = searchedText;
      await this.load();
    }
  }

  /** Reads the list from its start, up to as many accounts as `leastCount`. */
  async load(leastCount = 0): Promise<void> {
    this.#readCount += 1;
    const readNumber = this.#readCount;
    this.isReading = true;
    this.isReadingMore = false;
    this.moreProblem = null;
    try {
      let page = await this.#ports.readPage(this.searchedText, null);
      let users = page.users;
      while (
        readNumber === this.#readCount &&
        users.length < leastCount &&
        page.nextCursor !== null
      ) {
        page = await this.#ports.readPage(this.searchedText, page.nextCursor);
        users = withoutRepeats([...users, ...page.users]);
      }
      if (readNumber === this.#readCount) {
        this.view = { kind: "ready", users, nextCursor: page.nextCursor };
        this.#lastAdminId = page.lastAdminId;
      }
    } catch (error) {
      if (readNumber === this.#readCount && !this.#hasLeft(error)) {
        this.view = { kind: "failed", reason: problemMessageOf(error, this.#unexpectedAnswer) };
      }
    } finally {
      if (readNumber === this.#readCount) {
        this.isReading = false;
      }
    }
  }

  /** Adds the next page below the accounts that show. After a failure only `isAskedAgain` does. */
  async showMore(isAskedAgain = false): Promise<void> {
    const { view } = this;
    if (
      view.kind !== "ready" ||
      view.nextCursor === null ||
      this.isReading ||
      this.isReadingMore ||
      (this.moreProblem !== null && !isAskedAgain)
    ) {
      return;
    }
    const readNumber = this.#readCount;
    this.isReadingMore = true;
    this.moreProblem = null;
    try {
      const page = await this.#ports.readPage(this.searchedText, view.nextCursor);
      // An account may have changed while the page was on its way.
      if (readNumber === this.#readCount && this.view.kind === "ready") {
        this.view = {
          kind: "ready",
          users: withoutRepeats([...this.view.users, ...page.users]),
          nextCursor: page.nextCursor,
        };
      }
    } catch (error) {
      if (readNumber === this.#readCount && !this.#hasLeft(error)) {
        this.moreProblem = problemMessageOf(error, this.#unexpectedAnswer);
      }
    } finally {
      if (readNumber === this.#readCount) {
        this.isReadingMore = false;
      }
    }
  }

  /** Asks before the change, unless it is one the server would refuse. */
  ask(user: ListedUser, change: UserChange): void {
    if (!this.isForbidden(user, change)) {
      this.question = { user, change, problem: null, canBeAnswered: true };
      this.isQuestionOpen = true;
    }
  }

  /** Closes the question, but not while its change is on its way. */
  closeQuestion(): void {
    if (!this.isChanging) {
      this.isQuestionOpen = false;
    }
  }

  /** Makes the change that was asked about. */
  async answerQuestion(): Promise<void> {
    const { question } = this;
    if (question === null || !question.canBeAnswered || this.isChanging) {
      return;
    }
    const { user, change } = question;
    const isOwn = user.id === this.ownUserId;
    this.isChanging = true;
    this.question = { ...question, problem: null };
    try {
      await this.#send(user, change);
    } catch (error) {
      this.isChanging = false;
      if (!this.#hasLeft(error)) {
        await this.#showRefusal(question, error);
      }
      return;
    }
    if (isOwn && (change === "suspend" || change === "remove-admin")) {
      this.isChanging = false;
      this.isQuestionOpen = false;
      if (change === "suspend") {
        this.#ports.onSignedOut();
      } else {
        this.#ports.onAdminLost();
      }
      return;
    }
    this.#showChanged(user.id, change);
    // Before the dialog goes, so that no menu opens that is about to change.
    await this.#readLastAdmin(user);
    this.isChanging = false;
    this.isQuestionOpen = false;
    this.lastChange = { change, name: nameOf(user) };
  }

  async #send({ id }: ListedUser, change: UserChange): Promise<void> {
    if (change === "suspend" || change === "unsuspend") {
      await this.#ports.setSuspended(id, change === "suspend");
    } else {
      await this.#ports.setRole(id, change === "make-admin" ? "admin" : "member");
    }
  }

  /** Says in the dialog what happened; when the list was out of date, it is read again. */
  async #showRefusal(question: UserQuestion, error: unknown): Promise<void> {
    const isOutOfDate = isRefusal(error, "last_admin") || isRefusal(error, "not_found");
    this.question = {
      ...question,
      problem: problemMessageOf(error, this.#unexpectedAnswer),
      canBeAnswered: !isOutOfDate,
    };
    if (isOutOfDate) {
      await this.load(this.view.kind === "ready" ? this.view.users.length : 0);
    }
  }

  /** Changes the account where it stands, so that the list keeps its place. */
  #showChanged(userId: string, change: UserChange): void {
    if (this.view.kind !== "ready") {
      return;
    }
    const users = this.view.users.map((user): ListedUser => {
      if (user.id !== userId) {
        return user;
      }
      return change === "suspend" || change === "unsuspend"
        ? { ...user, isSuspended: change === "suspend" }
        : { ...user, role: change === "make-admin" ? "admin" : "member" };
    });
    this.view = { ...this.view, users };
  }

  /** Asks who the last admin is after a change; without an answer the server still judges. */
  async #readLastAdmin({ email }: ListedUser): Promise<void> {
    const readNumber = this.#readCount;
    try {
      const { lastAdminId } = await this.#ports.readPage(email, null);
      if (readNumber === this.#readCount) {
        this.#lastAdminId = lastAdminId;
      }
    } catch (error) {
      if (!this.#hasLeft(error)) {
        this.#lastAdminId = null;
      }
    }
  }

  /** Leaves the page when the session ended or the person is no admin any more. */
  #hasLeft(error: unknown): boolean {
    if (isSignedOut(error)) {
      this.#ports.onSignedOut();
      return true;
    }
    if (isRefusal(error, "forbidden")) {
      this.#ports.onAdminLost();
      return true;
    }
    return false;
  }
}

/** An account renamed between two pages can be on both; the list has it once, as it was read last. */
function withoutRepeats(users: ListedUser[]): ListedUser[] {
  return [...new Map(users.map((user) => [user.id, user])).values()];
}
