// The invitation page's steps on fake requests (TM-01.3 to TM-01.6).
import { expect, test, vi } from "vitest";

import type { AuthUser } from "#lib/server-api/auth-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { AcceptedInvitation, OpenedInvitation } from "#lib/server-api/teams-client.ts";

import { InvitationState, type InvitationPorts } from "./invitation-state.svelte.ts";

const invitation: OpenedInvitation = {
  kind: "team",
  teamName: "Online shop",
  inviterName: "Ada Admin",
  role: "member",
  email: "Bea@example.com",
  canCreateAccount: true,
};
const team: AcceptedInvitation = {
  kind: "team",
  id: "shop-team",
  name: "Online shop",
  role: "member",
};
const details = { name: "Bea", password: "battery staple ".repeat(2) };

const userWith = (email: string): AuthUser => ({ id: email, name: "Bea", email, role: "member" });

const refusal = (
  code: string,
  status: number,
  more: Partial<Pick<AuthRequestError, "fields" | "retryAfterSeconds">> = {},
) => new AuthRequestError({ code, status, message: `refused: ${code}`, ...more });

function stateWith(changes: Partial<InvitationPorts> = {}) {
  const ports = {
    readInvitation: vi.fn(async () => invitation),
    currentUser: vi.fn(async (): Promise<AuthUser | null> => null),
    signUp: vi.fn(async () => userWith("bea@example.com")),
    accept: vi.fn(async (): Promise<AcceptedInvitation> => team),
    readSignInWays: vi.fn(async () => ({ providerName: "Example", isPasswordSignInOn: true })),
    startAtProvider: vi.fn(async () => "https://login.example.com/authorize"),
    leaveTo: vi.fn(),
    signOut: vi.fn(async () => {}),
    forgetToken: vi.fn(),
    onAccepted: vi.fn(),
    onAccountCreated: vi.fn(),
    onDeclined: vi.fn(),
    ...changes,
  };
  const texts = {
    unexpectedAnswer: "Not understood.",
    signInAgainIn: (seconds: number) => `Again in ${seconds}.`,
  };
  return { state: new InvitationState(ports, texts), ports };
}

test("TM-01.3 signed out, making an account leads to Join, which adds the person", async () => {
  const { state, ports } = stateWith();
  await state.open("token");
  expect(state.view).toEqual({ kind: "signed-out", invitation });
  await state.createAccount(details);
  expect(ports.signUp).toHaveBeenCalledWith({ token: "token", ...details });
  // Emails compare without regard to case.
  expect(state.view).toEqual({ kind: "signed-in", invitation, email: "bea@example.com" });
  expect(ports.forgetToken).not.toHaveBeenCalled();
  await state.accept();
  expect(ports.accept).toHaveBeenCalledWith("token");
  expect(ports.forgetToken).toHaveBeenCalledOnce();
  expect(ports.onAccepted).toHaveBeenCalledWith(team);
});

test("SV-10.2 an account made with an invitation to the instance uses it up", async () => {
  const toInstance: OpenedInvitation = {
    kind: "instance",
    inviterName: "Ada Admin",
    email: "bea@example.com",
    canCreateAccount: true,
  };
  const { state, ports } = stateWith({ readInvitation: async () => toInstance });
  await state.open("token");
  await state.createAccount(details);
  expect(ports.signUp).toHaveBeenCalledWith({ token: "token", ...details });
  expect(ports.forgetToken).toHaveBeenCalledOnce();
  expect(ports.onAccountCreated).toHaveBeenCalledOnce();
  expect(ports.accept).not.toHaveBeenCalled();
});

test("TM-01.4 another account can only sign out, which keeps the invitation", async () => {
  const { state, ports } = stateWith({
    currentUser: async () => userWith("ada@example.com"),
    // A session that ended meanwhile is signed out all the same.
    signOut: async () => {
      throw refusal("unauthenticated", 401);
    },
  });
  await state.open("token");
  expect(state.view).toEqual({ kind: "other-account", invitation, email: "ada@example.com" });
  await state.signOut();
  expect(state.view).toEqual({ kind: "signed-out", invitation });
  expect(ports.forgetToken).not.toHaveBeenCalled();
});

test("TM-01.4 a refused Join looks again at who is signed in", async () => {
  const currentUser = vi
    .fn<() => Promise<AuthUser | null>>()
    .mockResolvedValueOnce(userWith("bea@example.com"))
    .mockResolvedValueOnce(userWith("ada@example.com"));
  const { state } = stateWith({
    currentUser,
    accept: async () => {
      throw refusal("invitation_email_mismatch", 403);
    },
  });
  await state.open("token");
  await state.accept();
  expect(state.view).toMatchObject({ kind: "other-account", email: "ada@example.com" });
  expect(state.problem).toBeNull();
});

test("TM-01.4 a Join after the session ended asks to sign in", async () => {
  const currentUser = vi
    .fn<() => Promise<AuthUser | null>>()
    .mockResolvedValueOnce(userWith("bea@example.com"))
    .mockResolvedValueOnce(null);
  const { state } = stateWith({
    currentUser,
    accept: async () => {
      throw refusal("unauthenticated", 401);
    },
  });
  await state.open("token");
  await state.accept();
  expect(state.view.kind).toBe("signed-out");
});

test("TM-01.6 a link that opens nothing is forgotten, on opening and on joining", async () => {
  const notFound = async () => {
    throw refusal("invitation_not_found", 404);
  };
  const opening = stateWith({ readInvitation: notFound });
  await opening.state.open("token");
  expect(opening.state.view).toEqual({ kind: "not-found" });
  expect(opening.ports.forgetToken).toHaveBeenCalledOnce();

  const joining = stateWith({
    currentUser: async () => userWith("bea@example.com"),
    accept: notFound,
  });
  await joining.state.open("token");
  await joining.state.accept();
  expect(joining.state.view).toEqual({ kind: "not-found" });
  expect(joining.ports.forgetToken).toHaveBeenCalledOnce();

  const withoutToken = stateWith();
  await withoutToken.state.open(null);
  expect(withoutToken.state.view).toEqual({ kind: "not-found" });
  expect(withoutToken.ports.readInvitation).not.toHaveBeenCalled();
});

test("TM-01.5 a refused account shows why, by field or above the buttons", async () => {
  const nameError = { name: { code: "required", message: "Enter a name." } };
  const signUp = vi
    .fn<InvitationPorts["signUp"]>()
    .mockRejectedValueOnce(refusal("invalid_fields", 422, { fields: nameError }))
    .mockRejectedValueOnce(refusal("email_taken", 409))
    .mockRejectedValueOnce(refusal("too_many_sign_ins", 429, { retryAfterSeconds: 30 }))
    .mockRejectedValueOnce(refusal("sign_up_closed", 403));
  const { state } = stateWith({ signUp });
  await state.open("token");
  await state.createAccount(details);
  expect(state.fieldErrors).toEqual(nameError);
  await state.createAccount(details);
  expect(state.fieldErrors).toEqual({
    email: { code: "email_taken", message: "refused: email_taken" },
  });
  await state.createAccount(details);
  expect(state.fieldErrors).toEqual({});
  expect(state.problem).toEqual(["refused: too_many_sign_ins", "Again in 30."]);
  await state.createAccount(details);
  expect(state.view).toEqual({
    kind: "signed-out",
    invitation: { ...invitation, canCreateAccount: false },
  });
  expect(state.problem).toBeNull();
});

test("TM-01.3 a failed read can be tried again, with the token kept", async () => {
  const readInvitation = vi
    .fn<InvitationPorts["readInvitation"]>()
    .mockRejectedValueOnce(refusal("unreachable", 0))
    .mockResolvedValueOnce(invitation);
  const { state, ports } = stateWith({ readInvitation });
  await state.open("token");
  expect(state.view).toEqual({ kind: "failed", reason: "refused: unreachable" });
  await state.tryAgain();
  expect(state.view.kind).toBe("signed-out");
  expect(readInvitation).toHaveBeenLastCalledWith("token");
  expect(ports.forgetToken).not.toHaveBeenCalled();
});

test("TM-01.3 a link opened meanwhile goes before the answer for the earlier one", async () => {
  let answerFirst: (answer: OpenedInvitation) => void = () => {};
  const readInvitation = vi
    .fn<InvitationPorts["readInvitation"]>()
    .mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)))
    .mockResolvedValueOnce({ ...invitation, teamName: "Second" });
  const { state } = stateWith({ readInvitation });
  const firstOpening = state.open("first");
  await state.open("second");
  answerFirst({ ...invitation, teamName: "First" });
  await firstOpening;
  expect(state.view).toMatchObject({ invitation: { teamName: "Second" } });
});

test("TM-01.3 Not now forgets the token without a request", async () => {
  const { state, ports } = stateWith({ currentUser: async () => userWith("bea@example.com") });
  await state.open("token");
  state.decline();
  expect(ports.forgetToken).toHaveBeenCalledOnce();
  expect(ports.onDeclined).toHaveBeenCalledWith(true);
  expect(ports.accept).not.toHaveBeenCalled();
});

test("TM-06.2 an invitation to a diagram is accepted into the diagram that is answered", async () => {
  // Above the invitation's level, as for somebody who had more already.
  const diagram: AcceptedInvitation = {
    kind: "diagram",
    id: "shop",
    name: "Online shop",
    level: "comment",
  };
  const diagramInvitation: OpenedInvitation = {
    kind: "diagram",
    diagramName: "Online shop",
    level: "view",
    inviterName: "Ada Admin",
    email: "bea@example.com",
    canCreateAccount: true,
  };
  const { state, ports } = stateWith({
    readInvitation: async () => diagramInvitation,
    currentUser: async () => userWith("bea@example.com"),
    accept: async () => diagram,
  });
  await state.open("token");
  expect(state.view).toMatchObject({ kind: "signed-in", invitation: diagramInvitation });
  await state.accept();
  expect(ports.onAccepted).toHaveBeenCalledWith(diagram);
  expect(ports.forgetToken).toHaveBeenCalledOnce();
});

test("TM-08.5 the way to the provider takes the invitation along and keeps its token", async () => {
  const { state, ports } = stateWith();
  await state.open("token");
  expect(state.signInWays.providerName).toBe("Example");
  await state.continueAtProvider();
  expect(ports.startAtProvider).toHaveBeenCalledWith("token");
  expect(ports.leaveTo).toHaveBeenCalledWith("https://login.example.com/authorize");
  expect(ports.forgetToken).not.toHaveBeenCalled();
  expect(state.runningAction).toBeNull();
});

test("TM-08.5 a refused way to the provider stays on the page and says why", async () => {
  const startAtProvider = vi
    .fn<() => Promise<string>>()
    .mockRejectedValueOnce(refusal("sign_in_failed", 401))
    .mockRejectedValueOnce(refusal("invitation_not_found", 404));
  const { state, ports } = stateWith({ startAtProvider });
  await state.open("token");
  await state.continueAtProvider();
  expect(state.problem).toEqual(["refused: sign_in_failed"]);
  expect(state.view).toEqual({ kind: "signed-out", invitation });
  await state.continueAtProvider();
  expect(state.view).toEqual({ kind: "not-found" });
  expect(ports.leaveTo).not.toHaveBeenCalled();
});

test("TM-08.2 a server that cannot say how people sign in shows the ways it always had", async () => {
  const { state } = stateWith({
    readSignInWays: async () => {
      throw refusal("unreachable", 0);
    },
  });
  await state.open("token");
  expect(state.view.kind).toBe("signed-out");
  expect(state.signInWays).toEqual({ providerName: null, isPasswordSignInOn: true });
});
