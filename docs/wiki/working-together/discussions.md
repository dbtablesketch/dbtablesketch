---
title: Discussions and threads
searchTitle: Discuss a database diagram with your team
description: Talk about a table, a group, a note or the whole diagram on your server, pin a thread to a spot on the canvas, mention people, and resolve what is settled.
---

A discussion is a conversation beside the diagram. It needs a
[self-hosted server](../getting-started.md#run-your-own-server). Everyone who
can open the diagram can read its discussions. To write, you need **Can
comment** or more: [what each level allows](./access.md#what-each-level-allows)
has the details.

A **thread** is a conversation too, with a pin at a spot on the canvas:
[Threads on the canvas](#threads-on-the-canvas). Messages, mentions, links, emails
and **Resolve** work the same in both.

Discussions are in the **Discussions** tab of the panel on the right. **View >
Discussions** opens and closes it, and so does Ctrl+; (Cmd+; on a Mac).

## Start a discussion

1. Right-click a table, a group or a note and choose **Discuss**. For the whole
   diagram, right-click the empty canvas and choose **Discuss the diagram**.
2. Write your message.
3. Click **Send**, or press Ctrl+Enter (Cmd+Enter on a Mac).

**New discussion** in the tab, or Ctrl+Shift+; (Cmd+Shift+; on a Mac), does the
same for the one object you have selected. With nothing selected, it is about
the whole diagram.

A column or a relationship has no discussions of its own. Discuss its table.

## Write a message

A message can have up to 10,000 characters. It understands this Markdown:
bold, italic, code and code blocks, quotes, lists and links. Everything else
shows as you typed it.

The menu of your own message has **Change** and **Delete**. A changed message
says "edited". A deleted one cannot be brought back.

If a message could not be sent, it stays in its field with the reason and **Try
again**.

### Mention somebody

Type `@` and a part of the name, then choose the person with the arrow keys and
Enter, or with a click. They find the discussion marked as unread.

You are offered everyone else who can open the diagram, also those who can only
view it. [Guests](./access.md#guests) are offered only the people who have
written in the diagram's discussions.

## Find discussions

- **On the canvas**, a badge on a table, group or note has the number of its
  open discussions. Click it to list them. **All discussions** goes back to the
  whole list. Badges are hidden when you zoom out so far that column names are
  not drawn.
- **In the tab**, **Open** and **Resolved** list the discussions, the one with
  the newest message first.
- **In a discussion**, **Show on canvas** selects what it is about and moves the
  canvas there.

**View > Show discussion badges** hides the badges for you, in this browser.

### Link to a discussion

**Copy link**, at the top of a discussion, copies a link that opens the diagram
with this discussion. Whoever follows it has to sign in and needs access to the
diagram.

### What is unread

A dot marks a discussion with a message you have not seen, in the list and on
its badge. The **Discussions** tab has the number of them.

A discussion is read once you have opened it and its newest message is in view.
**Mark all as read** does it for the whole diagram. Nobody else sees what you
have read.

When you open a diagram for the first time, only messages that mention you are
unread.

## Resolve

**Resolve** moves a discussion to **Resolved**, with your name and the time. Its
messages stay. **Undo** is there for 10 seconds, and **Reopen** after that. A
reply also opens it again.

Everyone who can write can resolve and reopen any discussion.

## Move a discussion

The menu of a discussion has:

- **Attach to another object**: then click a table, group or note, on the
  canvas or in the Tables list. Escape cancels.
- **Detach**: the discussion is then about the whole diagram.

The messages stay, and so does what everybody has read.

## Threads on the canvas

A thread shows as a round pin with the initials of the person who started it.

### Put a thread on the canvas

You need **Can comment** or more.

1. Choose **Thread** in the toolbar, or press `C`.
2. Click a spot, and write your message beside the pin.
3. Click **Send**. Until then nothing is stored, and Escape takes an empty pin away.

On a table or a group, the pin is connected to it and moves along. Anywhere else, on
a note too, it stays at its spot.

Without a mouse, press `C`, move the pin with the arrow keys, and put it there with
Enter. It starts on the selected object, or in the middle of the canvas.

### Read and answer a thread

Click a pin. The thread opens beside it, with its messages, a field for your reply,
**Resolve**, **Copy link** and a menu. Escape or a click on the empty canvas closes
it. A dot on the pin means that there is something you have not read.

The **Threads** tab, beside **Discussions**, lists all of them under **Open** and
**Resolved**, with the number of unread ones. **View > Threads** opens it. **Show on
canvas** goes to a thread's pin. In a narrow window, threads open in this tab.

The two tabs are apart: a thread is not under **Discussions**, and the badges on
tables do not count it.

### Move and connect a pin

With **Can comment** or more, drag a pin to another spot. Drop it on a table or a
group to connect it, and on the empty canvas to free it. The menu of the thread does
it too:

- **Connect to**: then click a table or a group, on the canvas or in the Tables list.
  Escape cancels.
- **Disconnect** leaves the pin where it is.

Undo does not move a pin back. If the table or the group is deleted, the pin stays at
its spot with all its messages. When the object comes back, the pin is connected again,
unless somebody has moved it meanwhile.

### Resolved, close together, hidden

- The pin of a **resolved** thread is faded and has a check mark. It opens as before,
  and a reply opens the thread again.
- Pins that would **cover each other** show as one, with the number of open threads.
  A click zooms in until they part, or lists them if they are at the same spot.
- **Show threads**, in the canvas controls and the **View** menu, hides all pins and
  shows them again, for you in this browser. The **Threads** tab stays.

## When the object is deleted

Its discussions stay, under "Deleted table users" for example. You can still
reply, resolve, or attach them to something else. If the table comes back,
through Undo or a restored [version](../editor/versions.md), its discussions are
on it again.

## Delete

**Delete discussion**, or **Delete thread**, in its menu, deletes all its messages for everybody. It
is there with **Can edit**, and for whoever started the discussion as long as
nobody else has written in it.

With **Can edit** you can also delete other people's messages. Nobody can change
what somebody else wrote.

Deleting the diagram deletes its discussions.

## Emails

On a server that [sends email](../self-hosting/email.md), you hear of
discussions while you are away, once your address is
[confirmed](../self-hosting/email.md#confirm-your-address):

- when somebody mentions you;
- when somebody writes in a discussion that you started, wrote in or were
  mentioned in;
- when somebody writes in any discussion of your own personal diagram.

An email goes out about two minutes after the message, and only if you have not
read it by then. After an email about new messages, no other comes for that
discussion until you have read it. A mention always sends one.

The email says who wrote and in which diagram, with a link to the discussion. It
does not have the message itself.

To turn them off, use **Mentions** and **New messages in discussions** under
**Settings > Notifications**, or the link in the email.

## New messages

Messages of others show as they are sent, without a reload, and what you are
typing stays as it is. Without a
[live connection](./live-editing.md#live-editing-is-not-available), they show
within 30 seconds.

## Where discussions do not show

Discussions and threads are not part of the diagram. They are not in its exports,
copies, images and versions, and no pins show while you present. Visitors of a [public link](../sharing/public-link.md) or
an [embed](../sharing/embeds.md) do not see that there are any.
