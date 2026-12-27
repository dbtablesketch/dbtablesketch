// The client of the audit log's endpoints on a fake `fetch` (SV-12.5, SV-12.7, SV-12.8).
import { expect, test } from "vitest";

import { AuditClient, auditExportAddress } from "./audit-client.ts";
import { AuthRequestError, unexpectedAnswerCode } from "./server-api-request.ts";

function clientAnswering(body: unknown) {
  const paths: string[] = [];
  const fetchFunction = (async (input: RequestInfo | URL) => {
    paths.push(String(input));
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  const messages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };
  return { paths, client: new AuditClient(messages, fetchFunction) };
}

test("SV-12.7 a page is asked for with its filters and comes under the page's names", async () => {
  const { client, paths } = clientAnswering({
    events: [
      {
        id: "1",
        at: "2026-12-13T09:30:00Z",
        kind: "diagram_deleted",
        person: { id: "ada", name: null, is_deleted: true },
        subject: { type: "diagram", id: "orders", name: null, is_deleted: true },
        details: {},
        concerned_person: null,
        invited_email: null,
      },
    ],
    next_cursor: "older",
  });
  const from = "2026-12-01T00:00:00.000Z";
  const page = await client.readPage({ kind: "team", teamId: "a/b" }, { from }, "newer");
  expect(paths).toEqual(["/api/teams/a%2Fb/audit?from=2026-12-01T00%3A00%3A00.000Z&cursor=newer"]);
  expect(page.nextCursor).toBe("older");
  expect(page.events[0]).toMatchObject({
    person: { id: "ada", name: null },
    subject: { type: "diagram", isDeleted: true },
    clientAddress: null,
  });
});

test("SV-12.7 people are searched by name, and an odd answer is refused", async () => {
  const { client, paths } = clientAnswering({ people: [] });
  const error = await client.findPeople({ kind: "instance" }, "a&b").catch((reason) => reason);
  expect(error).toBeInstanceOf(AuthRequestError);
  expect((error as AuthRequestError).code).toBe(unexpectedAnswerCode);
  expect(paths).toEqual(["/api/instance/audit/people?search=a%26b"]);
});

test("SV-12.8 the export's address has the filters and the kind of file", () => {
  const filter = { personId: "ada", kind: "signed_in" };
  expect(auditExportAddress({ kind: "instance" }, filter, "json")).toBe(
    "/api/instance/audit/export?person_id=ada&kind=signed_in&format=json",
  );
});
