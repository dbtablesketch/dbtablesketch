// The invitation page's state (TM-01.3 to TM-01.5, TM-06.2, SV-10.2): what the link is about and who is looking at
// it. The requests come in as functions, so the page on the server and the design preview share it.
import type { AuthUser, PublicInstance } from "#lib/server-api/auth-client.ts";
import { AuthRequestError, type FieldError } from "#lib/server-api/server-api-request.ts";
import type {
  AcceptedInvitation,
  InvitedSignUpDetails,
  OpenedInvitation,
} from "#lib/server-api/teams-client.ts";

export type InvitationView =
  | { kind: "loading" }
  /** The link opens nothing: used, replaced, withdrawn, expired or never made (TM-01.6). */
  | { kind: "not-found" }
  /** The invitation could not be read, such as without a connection. */
  | { kind: "failed"; reason: string }
  | { kind: "signed-out"; invitation: OpenedInvitation }
  /** Signed in with the invited email. */
  | { kind: "signed-in"; invitation: OpenedInvitation; email: string }
  /** Signed in with another email (TM-01.4). */
  | { kind: "other-account"; invitation: OpenedInvitation; email: string };

/** The sign-in provider's name, or null, and whether others than admins use passwords. */
export type SignInWays = Pick<PublicInstance, "providerName" | "isPasswordSignInOn">;

/** What the page asks for and tells. */
export type InvitationPorts = {
  readInvitation(token: string): Promise<OpenedInvitation>;
  /** The signed-in user, or null. */
  currentUser(): Promise<AuthUser | null>;
  signUp(details: InvitedSignUpDetails): Promise<AuthUser>;
  accept(token: string): Promise<AcceptedInvitation>;
  /** How people sign in on this server (TM-08.2, TM-08.8). */
  readSignInWays(): Promise<SignInWays>;
  /** Answers the provider's address for this invitation (TM-08.5). */
  startAtProvider(token: string): Promise<string>;
  /** Opens the provider's address in place of the page; the token is still kept then. */
  leaveTo(address: string): void;
  signOut(): Promise<void>;
  /** The token is of no more use, so nothing may keep it. */
  forgetToken(): void;
  onAccepted(accepted: AcceptedInvitation): void;
  /** The account an invitation to the instance is for is made, and there is nothing to accept. */
  onAccountCreated(): void;
  onDeclined(isSignedIn: boolean): void;
};

/** The page's words for a failure that has none of the server's. */
export type InvitationProblemTexts = {
  unexpectedAnswer: string;
  signInAgainIn(seconds: number): string;
};

type InvitationAction = "accept" | "create-account" | "sign-out" | "continue-at-provider";

export class InvitationState {
  view = $state.raw<InvitationView>({ kind: "loading" });
  /** The request that runs, for the button that started it. */
  runningAction = $state<InvitationAction | null>(null);
  signInWays = $state.raw<SignInWays>({ providerName: null, isPasswordSignInOn: true });
  /** The last action's failure, above the buttons. */
  problem = $state.raw<string[] | null>(null);
  fieldErrors = $state.raw<Record<string, FieldError>>({});

  readonly #ports: InvitationPorts;
  readonly #texts: InvitationProblemTexts;
  #token: string | null = null;
  /** Counts the opened links, so an answer for an earlier one changes nothing. */
  #openedCount = 0;

  constructor(ports: InvitationPorts, texts: InvitationProblemTexts) {
    this.#ports = ports;
    this.#texts = texts;
  }

  /** Reads the invitation and who is signed in. */
  async open(token: string | null): Promise<void> {
    this.#token = token;
    const openedCount = ++this.#openedCount;
    this.#clearProblems();
    if (token === null) {
      this.view = { kind: "not-found" };
      return;
    }
    this.view = { kind: "loading" };
    let nextView: InvitationView;
    try {
      const [invitation, user, signInWays] = await Promise.all([
        this.#ports.readInvitation(token),
        this.#ports.currentUser(),
        // A server that cannot say leaves the ways every server has.
        this.#ports.readSignInWays().catch(() => this.signInWays),
      ]);
      this.signInWays = signInWays;
      nextView = viewFor(invitation, user);
    } catch (error) {
      nextView = isCode(error, "invitation_not_found")
        ? { kind: "not-found" }
        : { kind: "failed", reason: this.#reasonOf(error) };
    }
    if (openedCount !== this.#openedCount) {
      return;
    }
    if (nextView.kind === "not-found") {
      this.#forgetToken();
    }
    this.view = nextView;
  }

  async tryAgain(): Promise<void> {
    await this.open(this.#token);
  }

  /** Joins the team, or becomes the diagram's guest. */
  async accept(): Promise<void> {
    await this.#run("accept", async (token) => {
      const accepted = await this.#ports.accept(token);
      this.#forgetToken();
      this.#ports.onAccepted(accepted);
    });
  }

  /**
   * Makes the account with the invited email. Joining is a step of its own (TM-01.3), but an invitation
   * to the instance is used up by it (SV-10.2).
   */
  async createAccount(details: { name: string; password: string }): Promise<void> {
    await this.#run("create-account", async (token, invitation) => {
      const user = await this.#ports.signUp({ token, ...details });
      if (invitation.kind === "instance") {
        this.#forgetToken();
        this.#ports.onAccountCreated();
      } else {
        this.view = viewFor(invitation, user);
      }
    });
  }

  /**
   * Leads to the provider, which makes the account there is none yet, or signs in (TM-08.5). The token
   * stays: somebody with an account comes back here to join.
   */
  async continueAtProvider(): Promise<void> {
    await this.#run("continue-at-provider", async (token) => {
      this.#ports.leaveTo(await this.#ports.startAtProvider(token));
    });
  }

  async signOut(): Promise<void> {
    await this.#run("sign-out", async (_token, invitation) => {
      try {
        await this.#ports.signOut();
      } catch (error) {
        // A session that already ended is signed out all the same.
        if (!(error instanceof AuthRequestError && error.status === 401)) {
          throw error;
        }
      }
      this.view = viewFor(invitation, null);
    });
  }

  /** The person says no for now: the link still works, but this tab forgets it. */
  decline(): void {
    const isSignedIn = this.view.kind === "signed-in" || this.view.kind === "other-account";
    this.#forgetToken();
    this.#ports.onDeclined(isSignedIn);
  }

  /** Takes the last action's messages away, as when the form is closed. */
  clearProblems(): void {
    this.#clearProblems();
  }

  /** Runs one action at a time and shows why it failed. */
  async #run(
    action: InvitationAction,
    steps: (token: string, invitation: OpenedInvitation) => Promise<void>,
  ): Promise<void> {
    const token = this.#token;
    if (this.runningAction !== null || token === null || !("invitation" in this.view)) {
      return;
    }
    const { invitation } = this.view;
    this.runningAction = action;
    this.#clearProblems();
    try {
      await steps(token, invitation);
    } catch (error) {
      await this.#showFailure(error, invitation);
    } finally {
      this.runningAction = null;
    }
  }

  async #showFailure(error: unknown, invitation: OpenedInvitation): Promise<void> {
    if (!(error instanceof AuthRequestError)) {
      this.problem = [this.#texts.unexpectedAnswer];
      return;
    }
    switch (error.code) {
      case "invitation_not_found":
        this.#forgetToken();
        this.view = { kind: "not-found" };
        return;
      case "invitation_email_mismatch":
      case "unauthenticated":
        // Somebody signed in or out in another tab, so who is looking is asked again.
        await this.#lookAgain(error, invitation);
        return;
      case "sign_up_closed":
        // It was closed after the page had loaded.
        this.view = viewFor({ ...invitation, canCreateAccount: false }, null);
        return;
      case "email_taken":
        this.fieldErrors = { email: { code: error.code, message: error.message } };
        return;
      case "invalid_fields":
        if (Object.keys(error.fields).length > 0) {
          this.fieldErrors = error.fields;
          return;
        }
    }
    this.problem =
      error.retryAfterSeconds === null
        ? [error.message]
        : [error.message, this.#texts.signInAgainIn(error.retryAfterSeconds)];
  }

  async #lookAgain(refusal: AuthRequestError, invitation: OpenedInvitation): Promise<void> {
    try {
      this.view = viewFor(invitation, await this.#ports.currentUser());
    } catch (error) {
      this.problem = [this.#reasonOf(error)];
      return;
    }
    if (this.view.kind === "signed-in") {
      this.problem = [refusal.message];
    }
  }

  #forgetToken(): void {
    this.#token = null;
    this.#ports.forgetToken();
  }

  #clearProblems(): void {
    this.problem = null;
    this.fieldErrors = {};
  }

  #reasonOf(error: unknown): string {
    return error instanceof AuthRequestError ? error.message : this.#texts.unexpectedAnswer;
  }
}

function isCode(error: unknown, code: string): boolean {
  return error instanceof AuthRequestError && error.code === code;
}

/** The view for the person who is signed in; emails compare without regard to case (AC-01.3). */
function viewFor(invitation: OpenedInvitation, user: AuthUser | null): InvitationView {
  if (user === null) {
    return { kind: "signed-out", invitation };
  }
  const isInvited = user.email.toLowerCase() === invitation.email.toLowerCase();
  return { kind: isInvited ? "signed-in" : "other-account", invitation, email: user.email };
}
