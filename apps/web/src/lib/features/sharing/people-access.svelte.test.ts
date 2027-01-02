// The people and groups in Manage access (TM-04.3 to TM-04.5, TM-07.3, TM-07.4) and its guests (TM-06.1, TM-06.5): shown at once, sent
// one by one for each entry, and put back when refused.
import { expect, test, vi } from "vitest";

import type {
  AccessList,
  Grantee,
  GuestInvitation,
  MadeGuestInvitation,
  PersonAccess,
} from "#lib/server-api/access-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import { givenLevelOf, type AccessEntry } from "./people-access-rules.ts";
import { PeopleAccess } from "./people-access.svelte.ts";

const everyone = { groupId: "everyone", name: "Everyone", isEveryone: true };

function personNamed(name: string, level: AccessLevel, isGuest = false): PersonAccess {
  const userId = name.toLowerCase();
  const source = { kind: "grant" } as const;
  const email = `${userId}@example.com`;
  return { userId, name, email, isGuest, grantedLevel: level, level, source };
}

const teamList: AccessList = {
  teamId: "team",
  managers: [{ ...personNamed("Ada", "admin"), source: { kind: "team_role", role: "owner" } }],
  people: [personNamed("Bea", "admin"), personNamed("Cleo", "edit")],
  groups: [{ ...everyone, level: "comment" }],
  invitations: [],
};

const danInvitation: GuestInvitation = {
  id: "for-dan",
  email: "dan@example.com",
  level: "view",
  inviterName: "Ada",
  expiresAt: "2027-01-03T10:00:00Z",
  emailStatus: "queued",
};

type SentChange = {
  grantee: Grantee;
  level: AccessLevel | null;
  answer: () => void;
  refuse: (error: Error) => void;
};

/** A server whose answers to changes the test gives; `stored.list` is what it lists. */
async function setUp(accessList: AccessList = teamList) {
  const stored = { list: accessList };
  const sent: SentChange[] = [];
  const send = (grantee: Grantee, level: AccessLevel | null) =>
    new Promise<void>((resolve, reject) => {
      sent.push({ grantee, level, answer: resolve, refuse: reject });
    });
  const readAccessList = vi.fn(async () => stored.list);
  const onManagingEnded = vi.fn();
  const invite = vi.fn(async (email: string): Promise<MadeGuestInvitation> => ({
    email,
    link: "/invite#token",
    emailStatus: "queued",
  }));
  const sendInvitationAgain = vi.fn(async (): Promise<MadeGuestInvitation> => ({
    email: "dan@example.com",
    link: "/invite#new-token",
    emailStatus: "queued",
  }));
  const revokeInvitation = vi.fn(async (): Promise<void> => {});
  const people = new PeopleAccess({
    loadPorts: async () => ({
      readOwnUserId: async () => "bea",
      readAccessList,
      listMembers: async () =>
        ["Ada", "Bea", "Cleo", "Dan"].map((name) => ({
          userId: name.toLowerCase(),
          name,
          email: `${name.toLowerCase()}@example.com`,
          role: name === "Ada" ? "owner" : "member",
        })),
      listGroups: async () => [
        { id: "everyone", name: "Everyone", isEveryone: true, memberUserIds: [] },
        { id: "backend", name: "Backend", isEveryone: false, memberUserIds: ["dan"] },
      ],
      setLevel: send,
      removeAccess: (grantee) => send(grantee, null),
      readIsEmailOn: async () => true,
      invite,
      sendInvitationAgain,
      revokeInvitation,
    }),
    unexpectedAnswer: "Not understood.",
    onManagingEnded,
  });
  await people.load();
  return {
    people,
    stored,
    sent,
    readAccessList,
    onManagingEnded,
    invite,
    sendInvitationAgain,
    revokeInvitation,
  };
}

const refusal = (code: string, status: number) =>
  new AuthRequestError({ code, status, message: `Refused: ${code}.` });

function entryNamed(people: PeopleAccess, name: string): AccessEntry {
  const found = people.entries.find((entry) => entry.name === name);
  if (found === undefined) {
    throw new Error(`${name} is not in the list`);
  }
  return found;
}

/** Each entry with the level given to it. */
const shownLevels = (people: PeopleAccess) =>
  Object.fromEntries(people.entries.map((entry) => [entry.name, givenLevelOf(entry)]));

test("TM-04.4 a level shows at once, and is put back with the reason when it is refused", async () => {
  const { people, sent } = await setUp();
  const changing = people.change(entryNamed(people, "Cleo"), "view");
  expect(shownLevels(people)).toEqual({ Everyone: "comment", Bea: "admin", Cleo: "view" });
  sent[0]!.refuse(refusal("internal", 500));
  expect(await changing).toBe("Refused: internal.");
  expect(shownLevels(people)).toEqual({ Everyone: "comment", Bea: "admin", Cleo: "edit" });
});

test("TM-04.4 two entries are on their way together, and each has an answer of its own", async () => {
  const { people, stored, sent } = await setUp();
  const lowering = people.change(entryNamed(people, "Cleo"), "view");
  const removing = people.change(entryNamed(people, "Everyone"), null);
  expect(shownLevels(people)).toEqual({ Bea: "admin", Cleo: "view" });
  expect(sent.map(({ grantee, level }) => [grantee.id, level])).toEqual([
    ["cleo", "view"],
    ["everyone", null],
  ]);
  sent[1]!.refuse(refusal("internal", 500));
  expect(await removing).toBe("Refused: internal.");
  expect(shownLevels(people)).toEqual({ Everyone: "comment", Bea: "admin", Cleo: "view" });
  stored.list = {
    ...teamList,
    people: [
      personNamed("Bea", "admin"),
      {
        ...personNamed("Cleo", "comment"),
        grantedLevel: "view",
        source: { kind: "group", groupId: "everyone", name: "Everyone" },
      },
    ],
  };
  sent[0]!.answer();
  expect(await lowering).toBeNull();
  // The server says what Cleo really has now (TM-04.5).
  expect(entryNamed(people, "Cleo")).toMatchObject({ grantedLevel: "view", level: "comment" });
});

test("TM-04.4 the last choice for an entry wins, sent after the one on its way", async () => {
  const { people, sent } = await setUp();
  const changing = people.change(entryNamed(people, "Cleo"), "view");
  expect(await people.change(entryNamed(people, "Cleo"), "comment")).toBeNull();
  expect(sent).toHaveLength(1);
  sent[0]!.answer();
  await vi.waitFor(() => expect(sent).toHaveLength(2));
  expect(sent[1]!.level).toBe("comment");
  expect(shownLevels(people).Cleo).toBe("comment");
  sent[1]!.answer();
  expect(await changing).toBeNull();
});

test("TM-04.4 the search has the team's own who are not in the list, by name or email", async () => {
  const { people, sent } = await setUp();
  const namesFor = (text: string) => people.findCandidates(text).map(({ name }) => name);
  expect(namesFor("")).toEqual([]);
  expect(namesFor("EXAMPLE.com")).toEqual(["Dan"]);
  expect(namesFor("a")).toEqual(["Backend", "Dan"]);
  expect(namesFor("ada")).toEqual([]);
  // What Dan has already, before anything is given.
  const [dan] = people.findCandidates("dan");
  expect(dan).toMatchObject({ level: "comment", source: { kind: "group", name: "Everyone" } });

  const adding = people.change(dan!, "view");
  expect(shownLevels(people)).toEqual({
    Everyone: "comment",
    Bea: "admin",
    Cleo: "edit",
    Dan: "view",
  });
  expect(entryNamed(people, "Dan")).toMatchObject({ level: "comment" });
  expect(namesFor("dan")).toEqual([]);
  sent[0]!.refuse(refusal("not_in_team", 422));
  expect(await adding).toBe("Refused: not_in_team.");
  expect(namesFor("dan")).toEqual(["Dan"]);
});

test("TM-07.3 only removing or lowering one's own entry is asked first", async () => {
  const { people } = await setUp();
  const own = entryNamed(people, "Bea");
  expect(people.isLoweringOneself(own, null)).toBe(true);
  expect(people.isLoweringOneself(own, "edit")).toBe(true);
  expect(people.isLoweringOneself(own, "admin")).toBe(false);
  expect(people.isLoweringOneself(entryNamed(people, "Cleo"), null)).toBe(false);
});

test("TM-07.4 a 403 on a change puts the entry back and ends managing, without another reason", async () => {
  const { people, sent, readAccessList, onManagingEnded } = await setUp();
  const changing = people.change(entryNamed(people, "Cleo"), "view");
  sent[0]!.refuse(refusal("forbidden", 403));
  expect(await changing).toBeNull();
  expect(onManagingEnded).toHaveBeenCalledTimes(1);
  expect(shownLevels(people).Cleo).toBe("edit");
  expect(readAccessList).toHaveBeenCalledTimes(1);
});

test("TM-07.3 managing ends when the list is refused after one's own entry is removed", async () => {
  const { people, sent, readAccessList, onManagingEnded } = await setUp();
  readAccessList.mockRejectedValue(refusal("not_found", 404));
  const removing = people.change(entryNamed(people, "Bea"), null);
  sent[0]!.answer();
  expect(await removing).toBeNull();
  expect(onManagingEnded).toHaveBeenCalledTimes(1);
});

test("TM-04.3 Private is the owner's alone only on a personal diagram without guests", async () => {
  const personalList = { ...teamList, teamId: null, people: [], groups: [] };
  expect((await setUp(personalList)).people.isOnlyForOwner).toBe(true);
  const guest = personNamed("Gus", "view", true);
  expect((await setUp({ ...personalList, people: [guest] })).people.isOnlyForOwner).toBe(false);
  expect((await setUp({ ...teamList, people: [] })).people.isOnlyForOwner).toBe(false);
});

test("TM-04.3 a list that cannot be read says why, and can be read again", async () => {
  const { people, readAccessList } = await setUp();
  readAccessList.mockRejectedValueOnce(refusal("internal", 500));
  await people.load();
  expect(people.status).toBe("failed");
  expect(people.problem).toBe("Refused: internal.");
  await people.load();
  expect(people.status).toBe("ready");
});

test("TM-06.1 inviting answers the link and reads the list again, where guests are apart", async () => {
  const guest = personNamed("Gus", "view", true);
  const { people, stored, invite } = await setUp({
    ...teamList,
    people: [...teamList.people, guest],
  });
  expect(people.guests.map(({ name }) => name)).toEqual(["Gus"]);
  expect(people.teamEntries.map(({ name }) => name)).toEqual(["Everyone", "Bea", "Cleo"]);

  stored.list = { ...stored.list, invitations: [danInvitation] };
  expect(await people.invite("dan@example.com", "view")).toEqual({
    kind: "made",
    invitation: { email: "dan@example.com", link: "/invite#token", emailStatus: "queued" },
  });
  expect(invite).toHaveBeenCalledWith("dan@example.com", "view");
  await vi.waitFor(() => expect(people.invitations).toEqual([danInvitation]));
});

test("TM-06.1 a refused invitation says why, at the email when it is about that", async () => {
  const { people, invite, onManagingEnded } = await setUp();
  const message = "Enter a valid email address.";
  invite.mockRejectedValueOnce(
    new AuthRequestError({
      code: "invalid_fields",
      status: 422,
      message: "Some fields are wrong.",
      fields: { email: { code: "invalid", message } },
    }),
  );
  expect(await people.invite("dan", "view")).toEqual({
    kind: "refused",
    emailError: message,
    problem: null,
  });
  invite.mockRejectedValueOnce(refusal("internal", 500));
  expect(await people.invite("dan@example.com", "view")).toEqual({
    kind: "refused",
    emailError: null,
    problem: "Refused: internal.",
  });
  expect(onManagingEnded).not.toHaveBeenCalled();
  invite.mockRejectedValueOnce(refusal("forbidden", 403));
  expect(await people.invite("dan@example.com", "view")).toBeNull();
  expect(onManagingEnded).toHaveBeenCalledOnce();
});

test("TM-06.5 a revoked invitation goes at once and comes back when that is refused", async () => {
  const { people, stored, revokeInvitation } = await setUp({
    ...teamList,
    invitations: [danInvitation],
  });
  revokeInvitation.mockRejectedValueOnce(refusal("internal", 500));
  const refused = people.revoke(danInvitation);
  expect(people.invitations).toEqual([]);
  expect(await refused).toBe("Refused: internal.");
  expect(people.invitations).toEqual([danInvitation]);

  stored.list = teamList;
  expect(await people.revoke(danInvitation)).toBeNull();
  expect(revokeInvitation).toHaveBeenLastCalledWith("for-dan");
  expect(people.invitations).toEqual([]);
});

test("TM-09.4 a guest's invitation is sent again, and one that is gone leaves the list", async () => {
  const { people, stored, sendInvitationAgain, onManagingEnded } = await setUp({
    ...teamList,
    invitations: [danInvitation],
  });
  expect(people.isEmailOn).toBe(true);
  stored.list = { ...teamList, invitations: [{ ...danInvitation, emailStatus: "sent" }] };
  expect(await people.sendAgain(danInvitation)).toEqual({
    kind: "made",
    invitation: { email: "dan@example.com", link: "/invite#new-token", emailStatus: "queued" },
  });
  expect(sendInvitationAgain).toHaveBeenCalledWith("for-dan");
  await vi.waitFor(() => expect(people.invitations[0]?.emailStatus).toBe("sent"));

  sendInvitationAgain.mockRejectedValueOnce(refusal("invitation_not_found", 404));
  stored.list = teamList;
  expect(await people.sendAgain(danInvitation)).toEqual({
    kind: "refused",
    problem: "Refused: invitation_not_found.",
  });
  await vi.waitFor(() => expect(people.invitations).toEqual([]));

  sendInvitationAgain.mockRejectedValueOnce(refusal("forbidden", 403));
  expect(await people.sendAgain(danInvitation)).toBeNull();
  expect(onManagingEnded).toHaveBeenCalledOnce();
});
