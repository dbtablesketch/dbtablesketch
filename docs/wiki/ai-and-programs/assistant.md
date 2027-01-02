---
title: The assistant
searchTitle: AI assistant for your database schema
description: Ask about the diagram you have open, have it reviewed, and get changes that you look at before you apply them.
---

The assistant is a chat beside the canvas. It answers questions about the open
diagram, reviews it, and suggests changes. It changes nothing itself: you apply
what you want.

It is there on a [self-hosted server](../getting-started.md#run-your-own-server)
whose admin has [set it up](../self-hosting/assistant.md), or with
[a key of your own](#with-a-key-of-your-own), for people who
[can edit](../working-together/access.md) the diagram. Without it, you can take the
diagram to [any AI chat](./your-own-ai.md).

An AI can be wrong. Read what it suggests before you apply it.

## Ask

1. Click **AI** in the top bar and choose **Ask the assistant**. In a narrow
   window, choose **View > Assistant**. The **AI** tab opens on the right.
2. Before your first message, read [where it goes](#where-your-messages-go) and
   click **Continue**.
3. To ask about some tables only, select them.
4. Write your **Message**. Enter sends it, and Shift+Enter starts a new line.

The answer shows while it is written. **Stop**, or Escape in the panel, ends it,
and what was complete by then stays. A table's name in the answer is a button that
shows the table on the canvas.

A diagram that is not saved yet has to be saved first.

- **Ask again**, below the last answer, replaces it with a new one about the
  diagram as it is now. Undo its changes first if you applied them.
- **Continue** goes on with an answer that says "The answer was cut off."

### Quick actions

A new chat, the **AI** button and the command palette have four things to begin
with:

| Action | What it does |
| --- | --- |
| **Generate schema** | Begins the message "Make a schema for". Say what your app does |
| **Review schema** | Asks at once what is wrong, missing or risky |
| **Explain schema** | Asks at once what the schema is for and how it fits together |
| **Add tables** | Begins the message "Add tables for". Say what is missing |

With tables selected, the second and the third are about those, and say so, such
as **Review 3 tables**. In a diagram without tables, only **Generate schema** can
be chosen.

## Where your messages go

Your server sends them to the AI provider that its admin chose, which can also be a
model on a computer of theirs. The panel names the host and the model. Each message
sends:

- the messages of this chat;
- the diagram's name, description and database;
- its tables, relationships, enums, groups and notes, with their comments;
- which tables you have selected;
- the changes suggested so far, when you continue an answer.

A review also sends the [issues](../editor/issues.md) of the diagram and how its
names are written. Your name, sample rows, discussions, threads, versions and other
diagrams are not sent. If your messages are to go to another host, or are paid with
another key than before, you are asked again.

### With a key of your own

You can also ask with an AI key that you pay for yourself, even when the admin has set
up no assistant. **AI** in the top bar then has **Use your own AI key**. [Your own AI
key](../self-hosting/accounts-and-settings.md#your-own-ai-key) says how to set it.

Your messages then go from your server to the provider you chose, with the same content
as above. The panel begins the line about the provider with **Your own key**, or with
**The server's AI** when the admin's is used. **Change** leads to your settings, where
you choose between the two. If one of them fails, the other is not used in its place.

## Apply a suggestion

An answer with changes says what they do in one line, such as "3 tables added, 1
column changed". Above it, **These would be lost** names the tables, columns,
relationships and enums that would be removed. Below it are the issues that the
changes would add and solve.

1. Click **View changes**. The [review](./your-own-ai.md#the-review) draws the
   diagram as it would be and lists every change.
2. Click **Apply** to make all of them, or **Close** to make none.

Others who have the diagram open see the changes once you apply them, as if you had
made them yourself. Before that, nobody but you sees a suggestion.

**Undo all**, at the answer, takes everything back in one step, and so does
**Undo** in the editor. You can apply the changes again after that. **Undo all** is
off, with the reason beside it, when:

- you made other changes since: undo those first;
- you opened the diagram again, which ends the undo history;
- you applied the changes in another tab: undo them there;
- somebody else has changed a part of them.

While the diagram is [locked](../editor/saving.md#lock-a-diagram), you can ask and look
at suggestions, and apply them once it is unlocked.

The assistant cannot change the diagram's name, its settings, its database or the
sample rows of a table. If a part of an answer does not fit the diagram, it is left
out, and the answer says why.

## Findings of a review

After **Review schema**, what the assistant found comes as a list of cards. Click a
card to read why it matters, see its tables and the changes that would put it
right. Some findings have no change: there you decide what to do.

A table with open findings has a badge on the canvas. Click it to open the first
card about that table. The badges are there once you have opened the **AI** tab, and
are not in exported images or when you present.

- **Apply** makes the changes that the card lists, as one step you can undo. If the
  card does not show all of them, first click **Show** with the number of the rest.
- **Review selected** takes several at once: check the boxes of the cards, click it,
  and apply all of their changes together in the review. If two do not go together,
  both are named and nothing is applied.
- **Dismiss** takes a card and its badge away. **Show dismissed**, with their number,
  brings them back.

The cards follow the diagram, whoever changes it. **Done** means that the diagram has
the change already. **Does not fit** means that the change cannot be made any more,
and the card says why.

## Arrange tables

Ask the assistant to organize the layout, and its answer has the card **Arrange
tables**. It is for the whole diagram, or for the tables and groups it lists.

Click **Arrange** to move them into a tidy layout that follows the relationships, as
with [Reset all
positions](../editor/canvas.md#lay-out-everything-again). Everything the card does
not list stays where it is, and so do locked tables. One **Undo** puts everything
back.

## Where the chat is kept

The chat, with its suggestions and findings, is in this browser only, for your
account and this diagram. Nobody else can open it in the app, and the server does not
store it. In another browser, you start with an empty chat.

It is deleted when:

- you click **New chat**, or send `/new`;
- you sign out in this browser;
- you delete the diagram in this browser, or open it here after somebody else has
  deleted it.

What you applied stays in the diagram. The browser keeps the newest 200 messages. In
a long chat, the assistant gets only the newest ones, and a line shows where they
begin: "The assistant no longer sees the messages above."

## When there is no answer

The panel says what went wrong and what you can do. Your message is back in the
field, with **Try again**.

- **You have no messages left today**: the admin has set a limit for each person. The
  panel says at what time you can ask again. Questions with your own key do not count.
- **Your last message is still being answered**, maybe in another tab: wait for it or
  stop it. You can have one answer at a time.
- **The provider refused the key, is out of credit or does not have the model**: tell
  the admin of the server. If it is your own key, change it in your settings.
- **The assistant took too long to answer**: try again, or ask for less at once.

A message can have up to 10,000 characters.
