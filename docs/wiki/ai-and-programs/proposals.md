---
title: Proposals
searchTitle: Review schema changes from an AI agent
description: A program or an AI agent proposes changes to a diagram on your server. Look at them on the canvas, then apply or decline them.
---

On a [self-hosted server](../getting-started.md#run-your-own-server), a program
or an AI agent cannot change a diagram that is there. It sends a proposal, and a
person decides.

- **Everyone who can open the diagram** can read its proposals.
- **People with Can edit** or **Can manage access** apply, decline, reopen and
  delete them.
- **People with Can comment** can let a program of theirs send one, and delete
  what it sent.

The table in [What each level allows](../working-together/access.md#what-each-level-allows)
has all of it. A program sends proposals [with a
token](./api-tokens.md#propose-a-change), an agent [once it is
connected](./connect-an-agent.md).

## Find a proposal

**View > Proposals** opens the **Proposals** tab in the panel on the right. The
number on the tab says how many are open. New ones and every decision show by
themselves while you have the diagram open.

**Open** has those that wait, and **Closed** has the others. Each row has the
title, who sent it, whether it came through the API or MCP, when, and how many days
are left. The name is that of the person whose token the program used.

Click a proposal to read its message. A program can also give you a link, which
opens the diagram with the review of the proposal. The link applies nothing.

## Look at it

Click **Review changes**. The [review](./your-own-ai.md#the-review) draws the
diagram as it would be and lists every change. Everyone who can open the diagram
can look at it.

The review is always about the diagram as it is now, not as it was when the
proposal was sent:

- **Edited since** marks a value that somebody has changed after the proposal was
  sent. The row has the value then, the value now and the proposed one. If you
  apply, the proposed one counts.
- **A change that does not fit any more** is named with the reason, such as "Add
  column discount: the table orders was deleted." The proposal cannot be applied
  then. The list shows the changes as they were sent. Once the reason is gone, the
  proposal fits again.

## Apply

For people with **Can edit**. You can also apply what your own program sent.

1. Click **Review changes** and look at what is listed.
2. Click **Apply** in the review. It is only there, so nobody applies what they
   have not opened.

All of the changes are made at once. The others who have the diagram open see them,
and read who applied the proposal.

### Go back

- **Undo** takes all of it back, as one step, for you who applied it. If somebody
  else has changed a part of it since, it stays, and the message says who that was.
- **The version from before** is always kept, whatever you do. It is named "Before
  applying:" and the title, and is in the [history](../editor/versions.md). The
  applied proposal has a link to it, **Preview the version before it**.

After an undo the proposal still counts as applied. Click **Reopen proposal** in the
message if you want to decide again.

### Without a live connection

If [live editing is not
available](../working-together/live-editing.md#live-editing-is-not-available), the
app asks before it applies. It saves your changes first, applies the proposal and
loads the diagram again. **Undo** cannot take it back then. Restore the version
from before.

### While the diagram is locked

Nobody can apply a proposal to a [locked diagram](../editor/saving.md#lock-a-diagram).
**Apply** is off and the review says "This diagram is locked." Programs can still send
proposals, and you can read and decline them. Unlock the diagram to apply one.

## Decline

For people with **Can edit**.

1. Click **Decline**, on the proposal or in its review.
2. Give a reason if you like, of up to 500 characters. The program can read it, and
   so can everyone who can open the diagram.
3. Click **Decline**.

The diagram stays as it is.

## Reopen

For people with **Can edit**. **Reopen** opens a proposal again that was declined,
applied or has expired. It then has 30 days from that moment, and the decision and
its reason are gone.

One that was applied and not undone can be opened again, but has nothing left to
change or does not fit.

## How long a proposal stays

An open proposal expires after 30 days. Nobody can apply or decline it then, but it
can be reopened. A diagram has at most 100 open proposals.

A closed proposal stays until somebody deletes it, or the diagram is deleted.
**Delete** asks first and removes it for everybody; it cannot be undone. The diagram
and its versions stay as they are. People with **Can edit** can delete every
proposal, and people with **Can comment** those that their own token sent.

- **The sender leaves**: their proposals stay. If the account was deleted, they are
  from "Deleted account".
- **The diagram moves** to another place: its proposals go with it.
- **Copies, exported files, public links and embeds** never have proposals.

## Two people decide at once

The first decision counts. The other person reads who has already applied or
declined the proposal, and nothing happens twice.
