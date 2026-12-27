// The client of a private diagram's embed on a fake `fetch` (SH-05).
import { expect, test } from "vitest";

import { EmbedClient } from "./embed-client.ts";

const messages = { unreachable: "No answer.", unexpectedAnswer: "Not understood." };

type SentRequest = { path: string; init: RequestInit; headers: Headers };

function clientAnswering(answer: () => Response | Promise<Response>) {
  const sent: SentRequest[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init: RequestInit = {}) => {
    sent.push({ path: String(path), init, headers: new Headers(init.headers) });
    return answer();
  }) as typeof fetch;
  return { client: new EmbedClient(messages, fetchFunction), sent };
}

const refusal = (status: number, code: string) => () =>
  Response.json({ error: { code, message: "Refused." } }, { status });

test("SH-05.4 a token is asked for with the session's cookie", async () => {
  const { client, sent } = clientAnswering(() =>
    Response.json({ token: "secret", expires_at: "" }, { status: 201 }),
  );
  expect(await client.createToken("a shop")).toBe("secret");
  expect(sent[0]?.path).toBe("/api/diagrams/a%20shop/embed-tokens");
  expect(sent[0]?.init).toMatchObject({ method: "POST", credentials: "same-origin" });
});

test("SH-05.4 a refused token says why", async () => {
  for (const [status, code] of [
    [401, "unauthenticated"],
    [404, "not_found"],
  ] as const) {
    const { client } = clientAnswering(refusal(status, code));
    await expect(client.createToken("shop")).rejects.toMatchObject({ code });
  }
});

test("SH-05.5 the diagram is read with the token in the header alone, and without a cookie", async () => {
  const document = { id: "shop", name: "Shop" };
  const { client, sent } = clientAnswering(() =>
    Response.json({ revision: 3, updated_at: "", document }, { headers: { ETag: 'W/"3"' } }),
  );
  const answer = await client.readDiagram("shop", "secret", null);
  expect(answer).toMatchObject({ kind: "diagram", entityTag: 'W/"3"', diagramId: "shop" });
  expect(sent[0]?.path).toBe("/api/embedded-diagrams/shop");
  expect(sent[0]?.init).toMatchObject({ credentials: "omit", cache: "no-store" });
  expect(sent[0]?.headers.get("Authorization")).toBe("Bearer secret");
  expect(sent[0]?.headers.get("If-None-Match")).toBeNull();
});

test("SH-05.6 the tag held is sent back, and 304 says nothing changed", async () => {
  const { client, sent } = clientAnswering(() => new Response(null, { status: 304 }));
  expect(await client.readDiagram("shop", "secret", 'W/"3"')).toEqual({ kind: "unchanged" });
  expect(sent[0]?.headers.get("If-None-Match")).toBe('W/"3"');
});

test("SH-05.6 the server's 401 and 404 say what is over", async () => {
  const signedOut = clientAnswering(refusal(401, "unauthenticated")).client;
  expect(await signedOut.readDiagram("shop", "secret", null)).toEqual({ kind: "signed_out" });
  const noAccess = clientAnswering(refusal(404, "not_found")).client;
  expect(await noAccess.readDiagram("shop", "secret", null)).toEqual({ kind: "no_access" });
});

test.each([
  ["no answer", () => Promise.reject(new TypeError("Failed to fetch")), "No answer."],
  ["a server error", () => Response.json({}, { status: 500 }), "Not understood."],
  ["a proxy's 401", () => new Response("<h1>401</h1>", { status: 401 }), "Not understood."],
  ["a proxy's 404", () => new Response("<h1>404</h1>", { status: 404 }), "Not understood."],
])("SH-05.6 %s is a failure to try again", async (_name, answer, message) => {
  await expect(clientAnswering(answer).client.readDiagram("shop", "secret", null)).rejects.toThrow(
    message,
  );
});
