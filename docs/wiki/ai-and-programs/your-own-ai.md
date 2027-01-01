---
title: Your own AI
searchTitle: Design a schema with the AI you already use
description: Ask any AI chat about your diagram, look at the changes it suggests before you apply them, and let an AI agent in your browser work with the open diagram.
---

You can work on a diagram with the AI you already use. This page is about both
ways to run the app, Browser and Self-Hosted. The app sends nothing to an AI
here: you copy a text and paste the answer back.

Everyone who can open a diagram can copy it for a chat. On a server, you need
[**Can edit**](../working-together/access.md) to apply an answer.

## The AI button

**AI**, in the editor's top bar, has what the app offers for AI. Two of its
entries are for an AI of your own:

- **Take to your AI** copies the open diagram with your question, and takes the
  answer.
- **AI prompts** opens a page with prompts, with which a chat designs a new
  diagram. See [AI prompts](../editor/links-and-tools.md#ai-prompts).

On a server, the button also has [the assistant](./assistant.md), which answers beside
the diagram, once the admin has set it up or you have set [a key of your
own](./assistant.md#with-a-key-of-your-own).

In a narrow window the button is not there. **Take to your AI** is also in the
**Edit** menu.

## Take to your AI

### Ask

1. To ask about a part of the diagram, select its tables, groups or notes. A
   group brings its tables.
2. Click **AI** and choose **Take to your AI**, or press Alt+K (Option+K on a
   Mac).
3. Under **What to take**, choose **Selection** or **Whole diagram**.
4. Write **Your question**, such as "Which tables do I need for gift cards?"
5. Click **Copy** and paste the text into your chat.

The text has your question, how the chat is to answer, and the schema with its
comments and notes. All of it goes to the chat's provider when you send it, so
read it first. Below it you see how many tables it has and about how many
tokens. If that is too much for your chat, take a selection.

### Use the answer

1. Copy the whole answer of the chat. The words around the changes may stay.
2. Open **Take to your AI** again and paste it under **The answer**.
3. Click **Show changes**. The [review](#the-review) opens.
4. Click **Apply** if you want the changes, or **Close** if not. After **Close**
   the answer is still there.

If no review opens, the dialog says why:

| What it says | What to do |
| --- | --- |
| No changes were found in this text. | The chat answered in words only. Ask it to answer with the changes, in the format your text describes |
| This answer has SQL in place of changes. (Or DBML.) | Click **Open in Import** to add it with [Import](../editor/import.md) |
| This answer belongs to another diagram. | Open the diagram you copied the text from |
| The changes in this answer are not valid JSON. | Part of the answer may be missing. Copy all of it, or ask the chat again |
| A change that cannot be made, and why | Give the chat this sentence and ask it to correct its answer |

An answer can add, change and delete tables, columns, relationships, indexes,
checks, enums, groups and notes. It cannot change the diagram's name, its
settings, its database or the sample rows of a table.

## The review

The review shows changes before they are made. It is the same for the answer of a
chat, for what an agent or [the assistant](./assistant.md) suggests, and for a
[proposal](./proposals.md). Nothing in the diagram changes until you click **Apply**.

An AI can be wrong, and its changes can look right all the same. Look above all
at what is removed.

**The canvas** shows the diagram as it would be:

- what is added is green, with a dashed outline;
- what changes is amber;
- what is removed is red, with its name crossed out, at its old place;
- everything else is pale.

New tables are placed beside the tables they belong to. Nothing that is there
moves, unless the changes say so.

**The list** beside it has every change, with the old and the new value, such as
"price: decimal(8,2) to decimal(10,2)". If tables, columns, relationships or enums
would be removed, **These would be lost** names them first. At the end are the
[issues](../editor/issues.md) that the changes would bring (**New issues**) and
those they would solve (**Solved issues**).

- Click a row to see it on the canvas. **Previous** and **Next** go from change to
  change.
- **Hide unchanged** leaves only what changes, and the tables its lines lead to.
- **Show layout changes** lists what is only moved, resized, colored or collapsed.
  The bar always counts these.

### Apply or close

**Apply** makes all the changes, or none. You cannot choose some of them. They are
one step, so one **Undo** takes all of them back. When others edit the diagram
too, that works until somebody
[changes a part of them](../working-together/live-editing.md#undo).

**Close**, or Escape, goes back to the editor. Nothing has changed there.

### When you cannot apply

- **There is nothing to apply**: the diagram has all of this already.
- **A change cannot be made**: the review says which one and why, for example
  because its table was deleted. If that is undone, you can apply again.
- **The diagram is locked**: [unlock it](../editor/saving.md#lock-a-diagram) first. **Take
  to your AI** has no place for an answer until then.
- **The code has errors**: correct them in [code mode](../editor/code-mode.md)
  first.
- **The diagram is being edited in another tab**, or you can no longer edit it.

If somebody else changes the diagram while you look, the review follows. When that
changes what is listed, it says "The diagram has changed." Look again before you
apply.

## An agent in your browser

Some browsers let a page offer tools to an AI agent that works in the browser.
This is called WebMCP. Today it needs:

- Chrome, with WebMCP turned on in `chrome://flags`;
- an agent in the browser that uses such tools;
- on your own server, an address with [HTTPS](../self-hosting/https-and-proxy.md).

Without them, nothing in the app looks different.

| Where you are | What the agent can do |
| --- | --- |
| On the list of your diagrams or a [Tools](../editor/links-and-tools.md#tools) page | Open a schema it wrote as a new diagram |
| In an empty diagram that you can edit | Fill it with a schema it wrote. One **Undo** takes it back |
| In the editor, in any diagram | Read it, with the changes you have not saved |
| In a diagram that you can edit | Suggest changes. The [review](#the-review) opens |

- **A new diagram is not saved** until you save it. What could not be kept of the
  schema is listed, as after an import.
- **The agent cannot apply, save, share, export or delete anything** with these
  tools. While a review is open, it cannot replace it with another.
- **Reading sends nothing by itself.** But what the agent reads goes to the AI it
  runs on.
- **What people typed is marked** for the agent, as data and not as instructions.
  It can still make mistakes, so read what it suggests.

### Turn it off

Open **File > Preferences** and turn off **Tools for an agent in this browser**.
This counts at once, in every tab, and this browser remembers it.

On a server, the admin turns these tools off for everybody together with
[the API](../self-hosting/accounts-and-settings.md#programs-and-agents).

An agent outside of the browser connects to your server with a token: see
[Connect an agent](./connect-an-agent.md).
