// The client of the proposals on a fake `fetch` (PR-02, PR-04, PR-06).
import { describe, expect, test } from "vitest";

import {
  ProposalClosedError,
  ProposalDoesNotFitError,
  ProposalsClient,
  type ProposalRequests,
} from "./proposals-client.ts";
import { AuthRequestError, unexpectedAnswerCode } from "./server-api-request.ts";

function clientAnswering(body: unknown, status = 200) {
  const requests: { method: string | undefined; path: string; body: unknown }[] = [];
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const sentBody = init?.body === undefined ? undefined : JSON.parse(String(init.body));
    requests.push({ method: init?.method, path: String(input), body: sentBody });
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  }) as typeof fetch;
  const messages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };
  return { requests, client: new ProposalsClient("shop/1", messages, fetchFunction) };
}

const refusing = (error: Record<string, unknown>, status = 409) =>
  clientAnswering({ error: { message: "Refused.", ...error } }, status).client;

const failureOf = (answer: Promise<unknown>) =>
  answer.then(
    () => null,
    (error: unknown) => error,
  );

const proposalsPath = "/api/diagrams/shop%2F1/proposals";
const sentAt = "2026-12-28T09:30:00Z";
const expiresAt = "2027-01-27T09:30:00Z";
const closedAt = "2026-12-29T10:00:00Z";

const openBody = {
  id: "wishlists",
  title: "Add wishlists",
  message: null,
  state: "open",
  counts: { added: 3, changed: 0, removed: 0, layout: 0 },
  sent_by: { id: "raihan", name: "Raihan" },
  sent_through: "api",
  created_at: sentAt,
  expires_at: expiresAt,
  closed_at: null,
  closed_by: null,
  decline_reason: null,
  applied_revision: null,
  applied_version_id: null,
};
const openProposal = {
  id: "wishlists",
  title: "Add wishlists",
  message: null,
  state: "open",
  sentBy: { id: "raihan", name: "Raihan" },
  sentThrough: "api",
  createdAt: sentAt,
  expiresAt,
  closedAt: null,
  closedBy: null,
  declineReason: null,
  appliedVersionId: null,
};
const declinedBody = {
  ...openBody,
  message: "For later.",
  state: "declined",
  sent_by: null,
  sent_through: "mcp",
  closed_at: closedAt,
  closed_by: { id: "rezaul", name: "Rezaul" },
  decline_reason: "Not now.",
};
const declinedProposal = {
  ...openProposal,
  message: "For later.",
  state: "declined",
  sentBy: null,
  sentThrough: "mcp",
  closedAt,
  closedBy: { id: "rezaul", name: "Rezaul" },
  declineReason: "Not now.",
};
const listBody = { proposals: [openBody, declinedBody], next_after: "wishlists", open_count: 7 };
const patch = { ops: [{ op: "table.delete" }], first_changes: { removed: [] } };

describe("each request and its answer", () => {
  test("PR-02.1 a list is read by its name and after a proposal", async () => {
    const { client, requests } = clientAnswering(listBody);
    expect(await client.listProposals("open", null)).toEqual({
      proposals: [openProposal, declinedProposal],
      nextAfter: "wishlists",
      openCount: 7,
    });
    await client.listProposals("closed", "a&b");
    expect(requests).toEqual([
      { method: "GET", path: `${proposalsPath}?state=open`, body: undefined },
      { method: "GET", path: `${proposalsPath}?state=closed&after=a%26b`, body: undefined },
    ]);
  });

  test("PR-02.1 one proposal comes with its patch as it was stored", async () => {
    const { client, requests } = clientAnswering({ ...openBody, ...patch });
    expect(await client.readProposal("a/b")).toEqual({ proposal: openProposal, patch });
    expect(requests).toEqual([{ method: "GET", path: `${proposalsPath}/a%2Fb`, body: undefined }]);
  });

  test("VH-07.3 an applied one names the version from before it", async () => {
    const appliedBody = { ...openBody, state: "applied", applied_version_id: "before" };
    const { client } = clientAnswering({ ...appliedBody, ...patch });
    const { proposal } = await client.readProposal("wishlists");
    expect(proposal).toMatchObject({ state: "applied", appliedVersionId: "before" });
  });

  test("AC-07.6 the photos of who sent it and who closed it are read, none for null", async () => {
    const { client } = clientAnswering({
      ...declinedBody,
      sent_by: { id: "raihan", name: "Raihan", avatar_id: null },
      closed_by: { id: "rezaul", name: "Rezaul", avatar_id: "5f0c2a9b" },
      ...patch,
    });
    const { proposal } = await client.readProposal("wishlists");
    expect(proposal.sentBy).toEqual({ id: "raihan", name: "Raihan" });
    expect(proposal.closedBy).toEqual({
      id: "rezaul",
      name: "Rezaul",
      photoAddress: "/api/avatars/5f0c2a9b",
    });
  });

  test("PR-04.5 PR-04.6 one is declined with a reason or none, and reopened", async () => {
    const { client, requests } = clientAnswering(declinedBody);
    expect(await client.declineProposal("a/b", "Not now.")).toEqual(declinedProposal);
    await client.declineProposal("wishlists", null);
    await client.reopenProposal("wishlists");
    expect(requests).toEqual([
      { method: "POST", path: `${proposalsPath}/a%2Fb/decline`, body: { reason: "Not now." } },
      { method: "POST", path: `${proposalsPath}/wishlists/decline`, body: { reason: null } },
      { method: "POST", path: `${proposalsPath}/wishlists/reopen`, body: undefined },
    ]);
  });

  test("PR-06.3 a deletion has no answer", async () => {
    const { client, requests } = clientAnswering(null, 204);
    await client.deleteProposal("wishlists");
    expect(requests).toEqual([
      { method: "DELETE", path: `${proposalsPath}/wishlists`, body: undefined },
    ]);
  });

  test("PR-04.1 one is applied as it was reviewed", async () => {
    const { client, requests } = clientAnswering({ revision: 12, version_id: "before" });
    const applied = await client.applyProposal("wishlists", { batchId: "batch", digest: "abc" });
    expect(applied).toEqual({ revision: 12, versionId: "before" });
    expect(requests).toEqual([
      {
        method: "POST",
        path: `${proposalsPath}/wishlists/apply`,
        body: { batch_id: "batch", digest: "abc" },
      },
    ]);
  });
});

describe("refusals", () => {
  const application = { batchId: "batch", digest: "abc" };

  test("PR-04.7 a closed proposal says how it was closed, by whom and when", async () => {
    const closed = {
      code: "proposal_closed",
      state: "applied",
      closed_at: closedAt,
      closed_by: { id: "rezaul", name: "Rezaul" },
    };
    for (const answer of [
      refusing(closed).declineProposal("wishlists", null),
      refusing(closed).applyProposal("wishlists", application),
    ]) {
      const error = await failureOf(answer);
      expect(error).toBeInstanceOf(ProposalClosedError);
      expect(error).toMatchObject({ status: 409, code: "proposal_closed", message: "Refused." });
      expect((error as ProposalClosedError).closing).toEqual({
        state: "applied",
        closedAt,
        closedBy: { id: "rezaul", name: "Rezaul" },
      });
    }
  });

  test("PR-04.7 an expired proposal was closed by nobody", async () => {
    const expired = { code: "proposal_closed", state: "expired", closed_at: null, closed_by: null };
    const error = await failureOf(refusing(expired).declineProposal("wishlists", null));
    expect((error as ProposalClosedError).closing).toEqual({
      state: "expired",
      closedAt: null,
      closedBy: null,
    });
  });

  test("PR-04.7 a refusal that does not say how it was closed is an odd answer", async () => {
    for (const state of [undefined, "open"]) {
      const refusal = { code: "proposal_closed", state, closed_at: null, closed_by: null };
      const error = await failureOf(refusing(refusal).declineProposal("wishlists", null));
      expect(error).not.toBeInstanceOf(ProposalClosedError);
      expect(error).toMatchObject({ code: unexpectedAnswerCode });
    }
  });

  test("PR-05.2 one that does not fit says which operation, when it is one", async () => {
    for (const [sentIndex, operationIndex] of [
      [3, 3],
      [undefined, null],
    ]) {
      const refusal = { code: "proposal_does_not_fit", op_index: sentIndex };
      const error = await failureOf(refusing(refusal).applyProposal("wishlists", application));
      expect(error).toBeInstanceOf(ProposalDoesNotFitError);
      expect((error as ProposalDoesNotFitError).operationIndex).toBe(operationIndex);
    }
  });

  test("PR-04.6 any other refusal keeps its code and its words", async () => {
    const error = await failureOf(
      refusing({ code: "too_many_proposals" }).reopenProposal("wishlists"),
    );
    expect(error).toBeInstanceOf(AuthRequestError);
    expect(error).toMatchObject({ code: "too_many_proposals", message: "Refused." });
  });
});

describe("an answer with another shape is refused", () => {
  const list = (client: ProposalRequests) => client.listProposals("open", null);
  const read = (client: ProposalRequests) => client.readProposal("wishlists");
  const listWith = (changes: object) => ({ ...listBody, proposals: [{ ...openBody, ...changes }] });

  test.each([
    ["no object", list, []],
    ["a list without its number", list, { ...listBody, open_count: undefined }],
    ["a list without its next page", list, { ...listBody, next_after: undefined }],
    ["an unknown state", list, listWith({ state: "waiting" })],
    ["an unknown way", list, listWith({ sent_through: "mail" })],
    ["a sender without a name", list, listWith({ sent_by: { id: "raihan" } })],
    ["a title that is none", list, listWith({ title: null })],
    ["a missing message", list, listWith({ message: undefined })],
    ["no operations", read, { ...openBody, first_changes: {} }],
    ["no first changes", read, { ...openBody, ops: [] }],
  ])("%s", async (_what, ask, body) => {
    const error = await failureOf(ask(clientAnswering(body).client));
    expect(error).toBeInstanceOf(AuthRequestError);
    expect(error).toMatchObject({ code: unexpectedAnswerCode, message: "Odd answer." });
  });
});
