// The client that moves a diagram to another place, on a fake `fetch` (DM-06.4, DM-06.5,
// DS-06.7).
import { expect, test } from "vitest";

import { moveDiagramMessages } from "#lib/i18n/move-diagram-messages.ts";

import { DiagramPlaceClient } from "./diagram-place-client.ts";

const messages = { unreachable: "No answer.", unexpectedAnswer: "Not understood." };

function clientAnswering(answer: () => Response) {
  const sent: string[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    sent.push([init?.method, String(path), init?.body].filter(Boolean).join(" "));
    return answer();
  }) as typeof fetch;
  return { client: new DiagramPlaceClient(messages, fetchFunction), sent };
}

test("DM-06.5 DS-06.7 DS-12.6 PR-01.5 what a move would do is asked for the place it goes to", async () => {
  const { client, sent } = clientAnswering(() =>
    Response.json({
      losing_access_count: 4,
      is_public: true,
      thread_count: 5,
      canvas_thread_count: 3,
      proposal_count: 2,
    }),
  );
  const outlook = {
    losingAccessCount: 4,
    isPublic: true,
    threadCount: 5,
    canvasThreadCount: 3,
    proposalCount: 2,
  };
  expect(await client.readMoveOutlook("orders", "shop")).toEqual(outlook);
  expect(await client.readMoveOutlook("orders", null)).toEqual(outlook);
  expect(sent).toEqual([
    "GET /api/diagrams/orders/place?team_id=shop",
    "GET /api/diagrams/orders/place",
  ]);
});

test("DM-06.5 DS-06.7 PR-01.5 an answer without a number is not read as nobody or none", async () => {
  const whole = {
    losing_access_count: 0,
    is_public: false,
    thread_count: 0,
    canvas_thread_count: 0,
    proposal_count: 0,
  };
  const incomplete = Object.keys(whole).map((field) => ({ ...whole, [field]: undefined }));
  for (const body of [null, {}, ...incomplete]) {
    const { client } = clientAnswering(() => Response.json(body));
    await expect(client.readMoveOutlook("orders", null)).rejects.toThrow("Not understood.");
  }
});

test("DM-06.4 the move sends the team, or null for the mover's own", async () => {
  const { client, sent } = clientAnswering(() => new Response(null, { status: 204 }));
  await client.moveDiagram("orders", "shop");
  await client.moveDiagram("orders", null);
  expect(sent).toEqual([
    'PUT /api/diagrams/orders/place {"team_id":"shop"}',
    'PUT /api/diagrams/orders/place {"team_id":null}',
  ]);
});

test("DS-06.7 DS-12.6 a move names the discussions and the threads that go with it", () => {
  const { discussionsGoAlong } = moveDiagramMessages;
  const oneSentence = (what: string) =>
    `Its ${what} goes with it, and the people there can read it.`;
  const severalSentence = (what: string) =>
    `Its ${what} go with it, and the people there can read them.`;
  expect(discussionsGoAlong(4, 2)).toBe(severalSentence("4 discussions and 2 threads"));
  expect(discussionsGoAlong(1, 1)).toBe(severalSentence("discussion and thread"));
  expect(discussionsGoAlong(4, 0)).toBe(severalSentence("4 discussions"));
  expect(discussionsGoAlong(0, 2)).toBe(severalSentence("2 threads"));
  expect(discussionsGoAlong(1, 0)).toBe(oneSentence("discussion"));
  expect(discussionsGoAlong(0, 1)).toBe(oneSentence("thread"));
});
