// The notifications client on a fake `fetch` that records each request.
import { expect, test } from "vitest";

import { notificationKindOf, NotificationsClient } from "./notifications-client.ts";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

function clientAnswering(body: unknown) {
  const requests: Array<{ path: string; init: RequestInit }> = [];
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ path: String(input), init: init ?? {} });
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  return { requests, client: new NotificationsClient(clientMessages, fetchFunction) };
}

test("AC-06.5 the switches are read, and a change sends its own kind only", async () => {
  const switches = {
    diagram_shared: true,
    invitation_accepted: false,
    discussion_mention: true,
    discussion_reply: false,
  };
  const { client, requests } = clientAnswering(switches);
  expect(await client.readSwitches()).toEqual(switches);
  await client.changeSwitch("diagram_shared", false);
  expect(requests.map(({ path, init }) => [init.method, path, init.body])).toEqual([
    ["GET", "/api/account/notifications", undefined],
    ["PUT", "/api/account/notifications", JSON.stringify({ diagram_shared: false })],
  ]);
});

test("AC-06.6 the token goes in the body and in no address", async () => {
  const { client, requests } = clientAnswering({ kind: "diagram_shared" });
  await client.unsubscribe("diagram_shared.ada.signature");
  expect(requests[0]?.path).toBe("/api/unsubscribe");
  expect(requests[0]?.init.method).toBe("POST");
  expect(requests[0]?.init.body).toBe(JSON.stringify({ token: "diagram_shared.ada.signature" }));
});

test("AC-06.6 a token names its kind before its first dot", () => {
  expect(notificationKindOf("invitation_accepted.ada.signature")).toBe("invitation_accepted");
  expect(notificationKindOf("discussion_mention.ada.signature")).toBe("discussion_mention");
  expect(notificationKindOf("discussion_reply.ada.signature")).toBe("discussion_reply");
  expect(notificationKindOf("something_else.ada.signature")).toBeNull();
  expect(notificationKindOf("")).toBeNull();
});
