// The client of one's own photo on a fake `fetch` (AC-07.4).
import { expect, test } from "vitest";

import { ProfilePhotoClient } from "./profile-photo-client.ts";
import { unexpectedAnswerCode } from "./server-api-request.ts";

function clientAnswering(answer: () => Response) {
  const requests: { path: string; init: RequestInit | undefined }[] = [];
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ path: String(input), init });
    return answer();
  }) as typeof fetch;
  const messages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };
  return { requests, client: new ProfilePhotoClient(messages, fetchFunction) };
}

const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });

test("AC-07.4 the photo is sent as it is with its type, and its new id comes back", async () => {
  const { client, requests } = clientAnswering(() => Response.json({ avatar_id: "a1" }));
  expect(await client.savePhoto(photo)).toBe("a1");
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    path: "/api/account/avatar",
    init: { method: "PUT", headers: { "Content-Type": "image/jpeg" } },
  });
  expect(requests[0]?.init?.body).toBe(photo);
});

test("AC-07.4 removing the photo sends nothing with it", async () => {
  const { client, requests } = clientAnswering(() => new Response(null, { status: 204 }));
  await client.removePhoto();
  expect(requests[0]).toMatchObject({
    path: "/api/account/avatar",
    init: { method: "DELETE", body: undefined },
  });
});

test("AC-07.4 an answer without an id is refused, and a refusal keeps its code", async () => {
  const odd = clientAnswering(() => Response.json({}));
  await expect(odd.client.savePhoto(photo)).rejects.toMatchObject({ code: unexpectedAnswerCode });
  const refused = clientAnswering(() =>
    Response.json(
      { error: { code: "too_many_avatar_changes", message: "Too often." } },
      { status: 429 },
    ),
  );
  await expect(refused.client.savePhoto(photo)).rejects.toMatchObject({
    code: "too_many_avatar_changes",
    message: "Too often.",
  });
});
