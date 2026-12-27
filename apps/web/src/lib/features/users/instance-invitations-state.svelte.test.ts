// The invitations to the instance on fake requests (SV-10.2).
import { expect, test, vi } from "vitest";

import type { PendingEmailStatus } from "#lib/server-api/invitation-email.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { MadeInvitation, PendingInvitation } from "#lib/server-api/teams-client.ts";

import {
  InstanceInvitationsState,
  type InstanceInvitationsPorts,
} from "./instance-invitations-state.svelte.ts";

const expiresAt = "2027-01-03T09:30:00Z";
const pendingFor = (
  email: string,
  emailStatus: PendingEmailStatus = "queued",
): PendingInvitation => ({
  id: email,
  email,
  role: "member",
  inviterName: "Ada",
  expiresAt,
  emailStatus,
});

const madeFor = (email: string, link: string): MadeInvitation => ({
  email,
  role: "member",
  expiresAt,
  link,
  emailStatus: "queued",
});

const refusal = (code: string, status: number, fields = {}) =>
  new AuthRequestError({ code, status, message: `refused: ${code}`, fields });

function stateWith(changes: Partial<InstanceInvitationsPorts> = {}) {
  let invitations = [pendingFor("dora@example.com")];
  const ports = {
    listInvitations: vi.fn(async () => invitations),
    invite: vi.fn(async (email: string) => {
      invitations = [...invitations, pendingFor(email)];
      return madeFor(email, "https://host/invite#token");
    }),
    readIsEmailOn: vi.fn(async () => true),
    sendInvitationAgain: vi.fn(async (invitationId: string) => madeFor(invitationId, "link")),
    revokeInvitation: vi.fn(async (invitationId: string) => {
      invitations = invitations.filter(({ id }) => id !== invitationId);
    }),
    onSignedOut: vi.fn(),
    onAdminLost: vi.fn(),
    ...changes,
  };
  return { ports, state: new InstanceInvitationsState(ports, "Not understood.") };
}

const shownEmails = ({ view }: InstanceInvitationsState) =>
  view.kind === "ready" ? view.invitations.map(({ email }) => email) : view.kind;

test("SV-10.2 the link is there until the dialog is gone, and the invitation is listed", async () => {
  const { state } = stateWith();
  await state.load();
  state.openDialog();
  await state.invite("fred@example.com");
  expect(state.madeInvitation?.link).toBe("https://host/invite#token");
  expect(shownEmails(state)).toEqual(["dora@example.com", "fred@example.com"]);
  state.closeDialog();
  expect(state.isDialogOpen).toBe(false);
  state.forgetDialog();
  expect(state.madeInvitation).toBeNull();
});

test("SV-10.2 the dialog stays open while its link is being made", async () => {
  let answer = () => {};
  const { state } = stateWith({
    invite: (email) =>
      new Promise((resolve) => {
        answer = () => resolve(madeFor(email, "link"));
      }),
  });
  state.openDialog();
  const inviting = state.invite("fred@example.com");
  state.closeDialog();
  expect(state.isDialogOpen).toBe(true);
  answer();
  await inviting;
  expect(state.madeInvitation?.link).toBe("link");
});

test("SV-10.2 a refused email is said at the field, every other refusal above the form", async () => {
  const fields = { email: { code: "invalid", message: "Enter an email address." } };
  const invite = vi
    .fn()
    .mockRejectedValueOnce(refusal("invalid_fields", 422, fields))
    .mockRejectedValueOnce(refusal("internal", 500));
  const { state } = stateWith({ invite });
  state.openDialog();
  await state.invite("fred");
  expect([state.emailError, state.inviteProblem]).toEqual(["Enter an email address.", null]);
  await state.invite("fred@example.com");
  expect([state.emailError, state.inviteProblem]).toEqual([null, "refused: internal"]);
  expect(state.madeInvitation).toBeNull();
});

test("SV-10.2 a revoked invitation leaves the list, and one that could not be revoked stays", async () => {
  const { state } = stateWith();
  await state.load();
  await state.revoke(pendingFor("dora@example.com"));
  expect(shownEmails(state)).toEqual([]);
  expect(state.revokedEmail).toBe("dora@example.com");

  const failing = stateWith({
    revokeInvitation: async () => {
      throw refusal("internal", 500);
    },
  });
  await failing.state.load();
  await failing.state.revoke(pendingFor("dora@example.com"));
  expect(shownEmails(failing.state)).toEqual(["dora@example.com"]);
  expect(failing.state.revokeProblem).toBe("refused: internal");
  expect(failing.state.revokedEmail).toBeNull();
});

test("SV-10.1 who is no admin any more leaves the page from the invitations too", async () => {
  const refused = async () => {
    throw refusal("forbidden", 403);
  };
  const { ports, state } = stateWith({ listInvitations: refused, invite: refused });
  await state.load();
  await state.invite("fred@example.com");
  expect(ports.onAdminLost).toHaveBeenCalledTimes(2);
  expect(state.inviteProblem).toBeNull();
});

test("TM-09.4 sending again answers the new link and reads the list again", async () => {
  const newLink = madeFor("dora@example.com", "https://host/invite#new-token");
  const sendInvitationAgain = vi.fn(async () => newLink);
  const listInvitations = vi
    .fn(async () => [pendingFor("dora@example.com", "sent")])
    .mockResolvedValueOnce([pendingFor("dora@example.com")]);
  const { state, ports } = stateWith({ sendInvitationAgain, listInvitations });
  await state.load();
  expect(state.isEmailOn).toBe(true);
  expect(await state.sendAgain(pendingFor("dora@example.com"))).toEqual({
    kind: "made",
    invitation: newLink,
  });
  await vi.waitFor(() =>
    expect(state.view).toEqual({
      kind: "ready",
      invitations: [pendingFor("dora@example.com", "sent")],
    }),
  );

  sendInvitationAgain.mockRejectedValueOnce(refusal("invitation_not_found", 404));
  expect(await state.sendAgain(pendingFor("dora@example.com"))).toEqual({
    kind: "refused",
    problem: "refused: invitation_not_found",
  });
  sendInvitationAgain.mockRejectedValueOnce(refusal("forbidden", 403));
  expect(await state.sendAgain(pendingFor("dora@example.com"))).toBeNull();
  expect(ports.onAdminLost).toHaveBeenCalledOnce();
});

test("TM-09.4 the list stays when its mails' status cannot be read again", async () => {
  const listInvitations = vi.fn(async () => [pendingFor("dora@example.com")]);
  const { state } = stateWith({ listInvitations });
  await state.load();
  listInvitations.mockRejectedValueOnce(refusal("internal", 500));
  await state.readMailStatusAgain();
  expect(shownEmails(state)).toEqual(["dora@example.com"]);
});
