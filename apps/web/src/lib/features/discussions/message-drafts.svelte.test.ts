// Text that is not sent yet: it stays until it is stored, and goes out with the same ids (DS-01.6).
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { heldBack, noConnection } from "./discussions-under-test.ts";
import { MentionablePeople } from "./mentionable-people.svelte.ts";
import { MessageDraft, MessageDrafts, type SentText } from "./message-drafts.svelte.ts";

function draftTools() {
  let idCount = 0;
  return {
    makeId: () => {
      idCount += 1;
      return `id ${idCount}`;
    },
    mentionable: new MentionablePeople(async () => []),
    unexpectedAnswer: "Odd answer.",
  };
}

/** Fails with each error in turn, then stores; notes what was sent. */
function requestFailingWith(...errors: unknown[]) {
  const sentTexts: SentText[] = [];
  const request = async (sentText: SentText) => {
    sentTexts.push(sentText);
    const error = errors.shift();
    if (error !== undefined) {
      throw error;
    }
    return "stored";
  };
  return { sentTexts, request };
}

test("DS-01.6 a failed text stays with its reason and goes out again with the same ids", async () => {
  const draft = new MessageDraft(draftTools());
  draft.text = "Why?";
  const { sentTexts, request } = requestFailingWith(noConnection());
  expect(await draft.send(request)).toBeNull();
  expect(draft.text).toBe("Why?");
  expect(draft.problem).toEqual({ code: "unreachable", reason: "No connection." });
  expect(await draft.send(request)).toBe("stored");
  expect(sentTexts[1]).toEqual(sentTexts[0]);
  expect(draft.text).toBe("");
  expect(draft.problem).toBeNull();
});

test("DS-01.6 another text or another target gets ids of its own", async () => {
  const draft = new MessageDraft(draftTools());
  const { sentTexts, request } = requestFailingWith(noConnection(), noConnection(), noConnection());
  draft.text = "Why?";
  await draft.send(request, "table users");
  await draft.send(request, "diagram");
  draft.text = "Why not?";
  await draft.send(request, "diagram");
  expect(new Set(sentTexts.map(({ messageId }) => messageId)).size).toBe(3);
  expect(new Set(sentTexts.map(({ threadId }) => threadId)).size).toBe(3);
});

test("DS-05.5 a text whose object the server did not have goes out about something else with the same ids", async () => {
  const draft = new MessageDraft(draftTools());
  const noObject = new AuthRequestError({
    code: "anchor_not_found",
    message: "No such object.",
    status: 422,
  });
  const { sentTexts, request } = requestFailingWith(noObject, noConnection(), noConnection());
  draft.text = "Why?";
  await draft.send(request, "table users");
  expect(draft.text).toBe("Why?");
  await draft.send(request, "diagram");
  expect(sentTexts[1]).toEqual(sentTexts[0]);
  // That answer may have been lost, so from here on another target is another thread again.
  await draft.send(request, "table orders");
  expect(sentTexts[2]?.threadId).not.toBe(sentTexts[1]?.threadId);
});

test("DS-01.6 the same words after a stored text are a new message", async () => {
  const draft = new MessageDraft(draftTools());
  const { sentTexts, request } = requestFailingWith();
  draft.text = "Yes";
  await draft.send(request);
  draft.text = "Yes";
  await draft.send(request);
  expect(sentTexts[1]?.messageId).not.toBe(sentTexts[0]?.messageId);
});

test("DS-01.2 an id that is taken is not used again", async () => {
  const draft = new MessageDraft(draftTools());
  const taken = new AuthRequestError({ code: "id_taken", message: "Taken.", status: 409 });
  const { sentTexts, request } = requestFailingWith(taken);
  draft.text = "Why?";
  await draft.send(request);
  await draft.send(request);
  expect(sentTexts[1]?.messageId).not.toBe(sentTexts[0]?.messageId);
});

test("DS-01.6 a refused text says why in the words of its field", async () => {
  const draft = new MessageDraft(draftTools());
  draft.text = "a\0";
  const refused = new AuthRequestError({
    code: "invalid_fields",
    message: "Some fields need changes.",
    status: 422,
    fields: { text: { code: "text_invalid", message: "Not that character." } },
  });
  await draft.send(requestFailingWith(refused).request);
  expect(draft.problem).toEqual({ code: "text_invalid", reason: "Not that character." });
});

test("DS-01.6 one text goes out at a time, and none that is empty", async () => {
  const draft = new MessageDraft(draftTools());
  const { sentTexts, request } = requestFailingWith();
  draft.text = " \n";
  expect(await draft.send(request)).toBeNull();
  draft.text = "Why?";
  const { released, release } = heldBack();
  const sending = draft.send((sentText) => released.then(() => request(sentText)));
  expect(draft.sending?.text).toBe("Why?");
  expect(await draft.send(request)).toBeNull();
  release();
  expect(await sending).toBe("stored");
  expect(draft.sending).toBeNull();
  expect(sentTexts).toHaveLength(1);
});

test("DS-01.6 what is typed while a text is on its way is lost neither way", async () => {
  for (const [error, expectedText] of [
    [undefined, "And how?"],
    [noConnection(), "Why?\n\nAnd how?"],
  ] as const) {
    const draft = new MessageDraft(draftTools());
    draft.text = "Why?";
    const { released, release } = heldBack();
    const { request } = requestFailingWith(...(error === undefined ? [] : [error]));
    const sending = draft.send((sentText) => released.then(() => request(sentText)));
    draft.text = "And how?";
    release();
    await sending;
    expect(draft.text).toBe(expectedText);
  }
});

test("DS-02.7 unsent text is kept apart for each thread, a new one and each changed message", () => {
  const drafts = new MessageDrafts(draftTools());
  expect(drafts.hasUnsentText).toBe(false);
  drafts.answerIn("first").text = "An answer";
  expect(drafts.answerIn("first").text).toBe("An answer");
  expect(drafts.answerIn("second").text).toBe("");
  expect(drafts.hasUnsentTextIn("first")).toBe(true);
  expect(drafts.hasUnsentTextIn("second")).toBe(false);
  drafts.forgetThread("first");
  expect(drafts.hasUnsentText).toBe(false);

  const change = drafts.startChange("second", "message", "Before");
  expect(change.text).toBe("Before");
  expect(drafts.hasUnsentText).toBe(false);
  change.text = "After";
  expect(drafts.startChange("second", "message", "Before").text).toBe("After");
  expect(drafts.changeOf("second", "message")).toBe(change);
  expect(drafts.changeOf("second", "other")).toBeNull();
  expect(drafts.hasUnsentText).toBe(true);
  drafts.endChange("second", "message");
  expect(drafts.hasUnsentText).toBe(false);

  drafts.newThread.text = "A new one";
  expect(drafts.hasUnsentText).toBe(true);
});

test("DS-09.1 a mention goes out as its id, and one that is refused keeps the text and says why", async () => {
  const omar = { id: "omar", name: "Omar" };
  const readPeople = vi.fn(async () => [omar]);
  const tools = { ...draftTools(), mentionable: new MentionablePeople(readPeople) };
  const draft = new MessageDraft(tools);
  await tools.mentionable.read();
  draft.edit("Ask @Omar ", 10);
  draft.mention(4, omar);
  const refused = new AuthRequestError({
    code: "mention_not_allowed",
    message: "Not here.",
    status: 422,
  });
  const { sentTexts, request } = requestFailingWith(refused);
  expect(await draft.send(request)).toBeNull();
  expect(sentTexts[0]).toMatchObject({ text: "Ask @{omar} ", mentions: [omar] });
  expect(draft.text).toBe("Ask @Omar ");
  expect(draft.problem?.reason).toContain("can no longer open this diagram");
  // Whoever may be mentioned is read anew.
  await tools.mentionable.read();
  expect(readPeople).toHaveBeenCalledTimes(2);

  // The same letters without the mention are another text.
  draft.edit("Ask Omar ", 4);
  draft.edit("Ask @Omar ", 5);
  expect(await draft.send(request)).toBe("stored");
  expect(sentTexts[1]?.text).toBe("Ask @Omar ");
  expect(sentTexts[1]?.messageId).not.toBe(sentTexts[0]?.messageId);
  expect(draft.field).toEqual({ text: "", mentions: [] });
});

test("DS-09.1 a changed message shows names, and is unchanged with the same people alone", () => {
  const omar = { id: "omar", name: "Omar" };
  const drafts = new MessageDrafts(draftTools());
  const change = drafts.startChange("thread", "message", "Ask @{omar}", [omar]);
  expect(change.text).toBe("Ask @Omar");
  expect(change.storedText).toBe("Ask @{omar}");
  expect(change.isUnchanged).toBe(true);
  change.text = "Ask @Oma";
  change.text = "Ask @Omar";
  expect(change.isUnchanged).toBe(false);
  expect(change.isUnsent).toBe(true);
});
