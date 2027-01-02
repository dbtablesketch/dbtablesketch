// The state of an audit log's page on fake requests (SV-12.7): pages, filters and what a refusal leads to.
import { expect, test, vi } from "vitest";

import type { AuditEvent, AuditPage } from "#lib/server-api/audit-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { noAuditFilters } from "./audit-filters.ts";
import { AuditLogState, type AuditLogPorts } from "./audit-log-state.svelte.ts";

const eventOf = (id: string): AuditEvent => ({
  id,
  at: "2026-12-13T09:30:00Z",
  kind: "signed_in",
  person: { id: "ada", name: "Ada" },
  subject: { type: "user", id: "ada", name: "Ada", isDeleted: false },
  details: {},
  concernedPerson: null,
  invitedEmail: null,
  clientAddress: null,
});

const refusal = (code: string, status: number) =>
  new AuthRequestError({ code, status, message: `refused: ${code}` });

const readTwoPages: AuditLogPorts["readPage"] = async (_filter, cursor) =>
  cursor === null
    ? { events: [eventOf("newest")], nextCursor: "older" }
    : { events: [eventOf("oldest")], nextCursor: null };

function stateWith(changes: Partial<AuditLogPorts> = {}) {
  const ports = {
    logKind: "instance" as const,
    findPeople: vi.fn(async () => []),
    exportAddress: vi.fn(() => "/export"),
    onSignedOut: vi.fn(),
    ...changes,
    readPage: vi.fn(changes.readPage ?? readTwoPages),
  };
  return { ports, state: new AuditLogState(ports, "Not understood.") };
}

const shownIds = ({ view }: AuditLogState) =>
  view.kind === "ready" ? view.events.map(({ id }) => id) : view.kind;

test("SV-12.7 Show more adds the next page below, until there is none", async () => {
  const { ports, state } = stateWith();
  await state.showFilters(noAuditFilters);
  expect(await state.showMore()).toBe(1);
  expect(shownIds(state)).toEqual(["newest", "oldest"]);
  expect(await state.showMore()).toBe(0);
  expect(ports.readPage.mock.calls).toEqual([
    [{}, null],
    [{}, "older"],
  ]);
});

test("SV-12.7 the same filters ask for nothing again, and others start at the newest", async () => {
  const { ports, state } = stateWith();
  await state.showFilters(noAuditFilters);
  await state.showFilters({ ...noAuditFilters });
  expect(ports.readPage).toHaveBeenCalledTimes(1);
  await state.showMore();
  await state.showFilters({ ...noAuditFilters, kind: "signed_in", personId: "ada" });
  expect(ports.readPage).toHaveBeenLastCalledWith({ kind: "signed_in", personId: "ada" }, null);
  expect(shownIds(state)).toEqual(["newest"]);
  expect(state.filteredPerson?.name).toBe("Ada");
});

test("SV-12.7 only the answer to the last filters shows, and no page of the ones before", async () => {
  const answers: ((page: AuditPage) => void)[] = [];
  const { state } = stateWith({
    readPage: () => new Promise<AuditPage>((resolve) => answers.push(resolve)),
  });
  const first = state.showFilters(noAuditFilters);
  answers[0]!({ events: [eventOf("all")], nextCursor: "older" });
  await first;
  const more = state.showMore();
  const signedIn = state.showFilters({ ...noAuditFilters, kind: "signed_in" });
  const failed = state.showFilters({ ...noAuditFilters, kind: "sign_in_failed" });
  answers[3]!({ events: [eventOf("failed")], nextCursor: null });
  answers[2]!({ events: [eventOf("signed in")], nextCursor: null });
  answers[1]!({ events: [eventOf("more")], nextCursor: null });
  await Promise.all([more, signedIn, failed]);
  expect(shownIds(state)).toEqual(["failed"]);
  expect([state.isReading, state.isReadingMore]).toEqual([false, false]);
});

test("SV-12.7 a next page that fails leaves the events, and can be asked for again", async () => {
  const { ports, state } = stateWith();
  await state.showFilters(noAuditFilters);
  ports.readPage.mockRejectedValueOnce(refusal("internal", 500));
  expect(await state.showMore()).toBe(0);
  expect(state.moreProblem).toBe("refused: internal");
  expect(shownIds(state)).toEqual(["newest"]);
  expect(await state.showMore()).toBe(1);
  expect(state.moreProblem).toBeNull();
});

test("SV-12.5 a refusal is said on a team's page, and leaves the instance's", async () => {
  const forbidden = () => Promise.reject(refusal("forbidden", 403));
  const { state: teamState } = stateWith({ logKind: "team", readPage: forbidden });
  await teamState.load();
  expect(teamState.view).toEqual({ kind: "refused", reason: "refused: forbidden" });

  const onForbidden = vi.fn();
  await stateWith({ readPage: forbidden, onForbidden }).state.load();
  expect(onForbidden).toHaveBeenCalledOnce();
});

test("SV-12.7 an ended session, an unknown team and a failure each lead somewhere", async () => {
  const signedOut = stateWith({ readPage: () => Promise.reject(refusal("unauthorized", 401)) });
  await signedOut.state.load();
  expect(signedOut.ports.onSignedOut).toHaveBeenCalledOnce();

  const unknownTeam = stateWith({ readTeamName: () => Promise.reject(refusal("not_found", 404)) });
  await unknownTeam.state.load();
  expect(unknownTeam.state.view.kind).toBe("not-found");

  const failing = stateWith({ readPage: () => Promise.reject(new Error("odd")) });
  await failing.state.load();
  expect(failing.state.view).toEqual({ kind: "failed", reason: "Not understood." });
});
