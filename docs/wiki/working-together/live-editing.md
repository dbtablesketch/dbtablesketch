---
title: Editing together
searchTitle: Edit an ER diagram together in real time
description: Several people edit one diagram at the same time on your server. See who is here, and what happens when two changes meet or the network is gone.
---

On a [self-hosted server](../getting-started.md#run-your-own-server), everyone
who can open a diagram sees each change as it is made, without a reload. People
with **Can edit** can all change it at the same time.
[Access to a diagram](./access.md) says how to let them in. There is nothing to
turn on.

## Who else is here

The top bar shows an avatar for each other person who has the diagram open. In
a narrow window it is one button, such as "2 here", with the list.

- **Point at an avatar** to read the name, and whether the person can only view
  or comment, or is a guest.
- **Click an avatar** to [follow](#follow-somebody) that person.

Somebody who closes the tab is gone within seconds. Somebody whose network is
lost is gone within a minute.

## Follow somebody

Click a person's avatar, and your canvas stays with what they see while they move
around and zoom. **Follow** and their name in the command palette (Ctrl+K, or Cmd+K
on a Mac) does the same. Everybody who can open the diagram can follow and be
followed, guests too.

A frame in the person's color says whom you follow. You can go on selecting and
editing. To end it, click **Stop** or the avatar again, press Escape, or move the
canvas yourself. It also ends when they leave or the connection is lost.

- **When they present**, you [present](../editor/canvas.md#present) along
  until they stop. Escape leaves both.
- **While they are in the code or the docs**, your canvas stays where it is, and the
  frame says where they are.
- **Whoever is followed** sees how many people follow them. Point at the number to
  read the names.
- **Two people cannot follow each other.** The avatar of somebody who follows you
  says **Follows you**.

To draw for each other while you present, turn on **Share my drawings**: see
[Draw together](../editor/canvas.md#draw-together).

## Pointers and selections

Each person has a color. In it, with their name, you see:

- their pointer on the canvas, until it leaves the canvas or rests for 30
  seconds;
- an outline around what they have selected. You can select and change the same
  thing;
- their cursor and selection in the [code](../editor/code-mode.md).

**View > Show other cursors** turns the pointers and the cursors in the code off
for you, in this browser. The avatars and outlines stay.

Others see only your name, never your email. Visitors of a
[public link](../sharing/public-link.md) or an [embed](../sharing/embeds.md) see
nobody, and you do not see them.

## When others change something

Your own work stays as it is: the text you are typing, the table you are
dragging, your selection, and the part of the canvas you look at.

If somebody deletes what you have open, it closes, and a message says who did
it: "Omar deleted this table." If you were typing in it, **Copy text** in the
message keeps your words.

## Two changes at the same moment

Most changes do not meet. If one person renames a column while another changes
its type, both changes stay. When they do meet, a message tells you:

| At the same moment | What happens |
| --- | --- |
| Two people set the same thing, such as a column's type | The change that reaches the server last stays. Both people read both values. |
| You change something that somebody has just deleted | Your change is not applied. The message says who deleted it, and what you wrote. |
| Somebody deletes what you have just changed | It is deleted. Undoing the delete brings it back with your change. |
| Two changes that cannot both be right, such as two primary keys on one table | The first one stays. The other person reads why theirs was not applied. |
| Two tables get the same name | Both stay, and are listed in [Issues](../editor/issues.md). |

Moving the same table gives no message: the last move stays.

## When somebody locks the diagram

Everyone with **Can edit** can [lock](../editor/saving.md#lock-a-diagram) a diagram
and unlock it again. The others read who did it, such as "Omar locked this diagram.",
and the editor turns read-only for everybody until somebody unlocks it. Discussions
and threads go on.

If a change of yours was on its way at that moment, or you made it while you were
offline, it is not in the diagram. You see it in a list, and **Save as a copy** keeps
it in a new diagram, which is not locked.

## Undo

**Undo** takes back your own last step in this tab, never somebody else's. The
others see it as a change.

If somebody has changed the same thing since, their change stays, and a message
says so: "Nothing to undo: Omar has changed this since." The next Undo goes to
your step before that.

- **Something you added** stays if others have changed it since. Delete it if
  you do not want it.
- **An import, a change of database, a restored version, or changes you applied
  in a [review](../ai-and-programs/your-own-ai.md#the-review)** can only be undone
  as a whole, so not after others have changed a part of it.

## Write code together

Several people can type in [code mode](../editor/code-mode.md) at once, even in
the same table. What you type reaches the others when you pause and the code
has no errors.

**While your code has errors**, it stays with you. The top bar says "Fix the
errors in the code to save it." The others can go on, in the code and on the
canvas.

**If your code no longer fits**, because somebody deleted a table you refer to
for example, a message says who changed what. Your text stays in your editor
with the errors marked.

## Without a network

You can go on editing. The top bar counts what waits: "Offline. 3 changes are
waiting." Keep the tab open. Once the connection is back, your changes are sent
by themselves, and you get what the others did.

- **Some changes no longer fit**: they are in one list, each with the reason and
  what you wrote. Everything else you changed is in the diagram.
- **The tab was closed**: open the diagram again in the same browser, with the
  same account. **Restore changes** sends what the server never got, and
  **Discard** drops it.
- **You were away for more than a day**: your changes are not sent. Choose
  **Save as a copy** to keep your version as a new diagram, or **Reload** to
  drop it and open the diagram as it is now.

If the server was updated meanwhile, the editor says "DBTableSketch was
updated." Click **Reload**. Your changes are kept in this browser and sent after
that.

## Live editing is not available

This message means that the browser reached the server, but could not open a
live connection. Often a proxy in between does not let it through. Tell whoever
runs the server: [HTTPS and a proxy](../self-hosting/https-and-proxy.md#live-connections)
says what to set.

You can still edit. The diagram is then
[saved as a whole](../editor/saving.md#without-a-live-connection), and you see
the changes of others only after a reload. The next time you open the diagram,
the editor tries again.
