// The state of /settings/users on fake requests (SV-10): the search, the pages, the changes and what a
// refusal leads to.
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { ListedUser, UserPage } from "#lib/server-api/users-client.ts";

import { UsersState, changesOf, type UserChange, type UsersPorts } from "./users-state.svelte.ts";

const userOf = (id: string, changes: Partial<ListedUser> = {}): ListedUser => ({
  id,
  name: id,
  email: `${id}@example.com`,
  role: "member",
  isSuspended: false,
  createdAt: "2026-12-13T09:30:00Z",
  lastSignInAt: null,
  ...changes,
});

const ada = userOf("ada", { role: "admin" });
const bea = userOf("bea");

const pageOf = (users: ListedUser[], nextCursor: string | null = null): UserPage => ({
  users,
  nextCursor,
  lastAdminId: "ada",
});

const refusal = (code: string, status: number) =>
  new AuthRequestError({ code, status, message: `refused: ${code}` });

function stateWith(changes: Partial<UsersPorts> = {}) {
  const ports = {
    ownUserId: "ada",
    onSignedOut: vi.fn(),
    onAdminLost: vi.fn(),
    readPage: vi.fn(changes.readPage ?? (async () => pageOf([ada, bea]))),
    setSuspended: vi.fn(changes.setSuspended ?? (async () => {})),
    setRole: vi.fn(changes.setRole ?? (async () => {})),
    removePhoto: vi.fn(changes.removePhoto ?? (async () => {})),
  };
  return { ports, state: new UsersState(ports, "Not understood.") };
}

const shownIds = ({ view }: UsersState) =>
  view.kind === "ready" ? view.users.map(({ id }) => id) : view.kind;
const shownUser = ({ view }: UsersState, userId: string) =>
  view.kind === "ready" ? view.users.find(({ id }) => id === userId) : undefined;

async function change(state: UsersState, user: ListedUser, wanted: UserChange) {
  state.ask(user, wanted);
  await state.answerQuestion();
}

test("SV-10.1 the next page comes below, and an account on both pages shows once", async () => {
  const { ports, state } = stateWith({
    readPage: async (_search, cursor) =>
      cursor === null ? pageOf([ada, bea], "more") : pageOf([userOf("bea"), userOf("cleo")]),
  });
  await state.load();
  await state.showMore();
  await state.showMore();
  expect(shownIds(state)).toEqual(["ada", "bea", "cleo"]);
  expect(ports.readPage).toHaveBeenCalledTimes(2);
});

test("SV-10.1 only the answer to the last search shows", async () => {
  const answers: ((page: UserPage) => void)[] = [];
  const { state } = stateWith({
    readPage: () => new Promise<UserPage>((resolve) => answers.push(resolve)),
  });
  const first = state.search("a");
  const second = state.search("be");
  answers[1]!(pageOf([bea]));
  answers[0]!(pageOf([ada, bea]));
  await Promise.all([first, second]);
  expect(shownIds(state)).toEqual(["bea"]);
  expect(state.isReading).toBe(false);
});

test("SV-10.1 a next page that fails is asked for again only when the person says so", async () => {
  let hasFailed = false;
  const { ports, state } = stateWith({
    readPage: async (_search, cursor) => {
      if (cursor === null) {
        return pageOf([ada], "more");
      }
      if (!hasFailed) {
        hasFailed = true;
        throw refusal("internal", 500);
      }
      return pageOf([bea]);
    },
  });
  await state.load();
  await state.showMore();
  expect(state.moreProblem).toBe("refused: internal");
  await state.showMore();
  expect(ports.readPage).toHaveBeenCalledTimes(2);
  await state.showMore(true);
  expect(shownIds(state)).toEqual(["ada", "bea"]);
  expect(state.moreProblem).toBeNull();
});

test("SV-10.3 a suspended account keeps its place and says so", async () => {
  const { ports, state } = stateWith();
  await state.load();
  await change(state, bea, "suspend");
  expect(ports.setSuspended).toHaveBeenCalledWith("bea", true);
  expect(shownUser(state, "bea")?.isSuspended).toBe(true);
  expect(shownIds(state)).toEqual(["ada", "bea"]);
  expect(state.isQuestionOpen).toBe(false);
  expect(state.lastChange).toEqual({ change: "suspend", name: "bea" });
});

test("AC-07.7 a photo is removed from an account that has one, and not from one's own", async () => {
  const withPhoto = userOf("bea", { photoAddress: "/api/avatars/a1" });
  const { ports, state } = stateWith({ readPage: async () => pageOf([ada, withPhoto]) });
  expect(changesOf(withPhoto, "ada")).toContain("remove-photo");
  expect(changesOf(withPhoto, "bea")).not.toContain("remove-photo");
  expect(changesOf(bea, "ada")).not.toContain("remove-photo");
  await state.load();
  await change(state, withPhoto, "remove-photo");
  expect(ports.removePhoto).toHaveBeenCalledWith("bea");
  expect(ports.setRole).not.toHaveBeenCalled();
  expect(shownUser(state, "bea")).toEqual({ ...withPhoto, photoAddress: null });
  expect(state.lastChange).toEqual({ change: "remove-photo", name: "bea" });
});

test("SV-10.4 what the last admin may not do is not asked, and is once there is another", async () => {
  let lastAdminId: string | null = "ada";
  const { ports, state } = stateWith({
    readPage: async () => ({ ...pageOf([ada, bea]), lastAdminId }),
  });
  await state.load();
  for (const forbidden of ["suspend", "remove-admin"] as const) {
    expect(state.isForbidden(ada, forbidden)).toBe(true);
    state.ask(ada, forbidden);
    expect(state.isQuestionOpen).toBe(false);
  }
  expect(state.isForbidden(bea, "suspend")).toBe(false);
  lastAdminId = null;
  await change(state, bea, "make-admin");
  expect(ports.setRole).toHaveBeenCalledWith("bea", "admin");
  expect(shownUser(state, "bea")?.role).toBe("admin");
  expect(state.isForbidden(ada, "remove-admin")).toBe(false);
});

test("SV-10.4 whoever removes or suspends themself leaves the page", async () => {
  const anotherAdmin = { readPage: async () => ({ ...pageOf([ada, bea]), lastAdminId: null }) };
  const removed = stateWith(anotherAdmin);
  await removed.state.load();
  await change(removed.state, ada, "remove-admin");
  expect(removed.ports.onAdminLost).toHaveBeenCalledOnce();
  expect(removed.ports.onSignedOut).not.toHaveBeenCalled();

  const suspended = stateWith(anotherAdmin);
  await suspended.state.load();
  await change(suspended.state, ada, "suspend");
  expect(suspended.ports.onSignedOut).toHaveBeenCalledOnce();
});

test.each(["last_admin", "not_found"])(
  "SV-10.4 a refusal with %s is said in the dialog, and the whole list is read again",
  async (code) => {
    let isGone = false;
    const { state } = stateWith({
      readPage: async (_search, cursor) => {
        if (cursor === null) {
          return pageOf([ada], "more");
        }
        return pageOf(isGone ? [userOf("cleo")] : [bea, userOf("cleo")]);
      },
      setSuspended: async () => {
        isGone = true;
        throw refusal(code, 409);
      },
    });
    await state.load();
    await state.showMore();
    await change(state, bea, "suspend");
    expect(state.isQuestionOpen).toBe(true);
    expect(state.question).toMatchObject({ problem: `refused: ${code}`, canBeAnswered: false });
    expect(shownIds(state)).toEqual(["ada", "cleo"]);
  },
);

test("SV-10.3 a change that got no answer can be tried again in the dialog", async () => {
  let attempts = 0;
  const { state } = stateWith({
    setSuspended: async () => {
      attempts += 1;
      if (attempts === 1) {
        throw refusal("unreachable", 0);
      }
    },
  });
  await state.load();
  await change(state, bea, "suspend");
  expect(state.question).toMatchObject({ problem: "refused: unreachable", canBeAnswered: true });
  await state.answerQuestion();
  expect(state.isQuestionOpen).toBe(false);
  expect(shownUser(state, "bea")?.isSuspended).toBe(true);
});

test("SV-10.1 who is signed out or no admin any more leaves the page", async () => {
  for (const [code, status, left] of [
    ["unauthenticated", 401, "onSignedOut"],
    ["forbidden", 403, "onAdminLost"],
  ] as const) {
    const refused = async () => {
      throw refusal(code, status);
    };
    const reading = stateWith({ readPage: refused });
    await reading.state.load();
    expect(reading.ports[left]).toHaveBeenCalledOnce();
    expect(reading.state.view.kind).toBe("loading");

    const changing = stateWith({ setRole: refused });
    await changing.state.load();
    await change(changing.state, bea, "make-admin");
    expect(changing.ports[left]).toHaveBeenCalledOnce();
  }
});
